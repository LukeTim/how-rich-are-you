const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A polite HTTP client for public data sites: it spaces requests out and
 * retries when rate-limited, on server errors (honouring Retry-After) and
 * when the connection drops, whether before or during the download.
 */
export class HttpClient {
  #fetch;
  #minIntervalMs;
  #maxAttempts;
  #retryDelayMs;
  #log;
  #lastRequestAt = 0;

  constructor({ fetchImpl = globalThis.fetch, minIntervalMs = 1000, maxAttempts = 5, retryDelayMs = 2000, log = () => {} } = {}) {
    this.#fetch = fetchImpl;
    this.#minIntervalMs = minIntervalMs;
    this.#maxAttempts = maxAttempts;
    this.#retryDelayMs = retryDelayMs;
    this.#log = log;
  }

  async getJson(url) {
    return this.#get(url, (response) => response.json());
  }

  /** @returns {Promise<Buffer>} */
  async getBytes(url) {
    return this.#get(url, async (response) => Buffer.from(await response.arrayBuffer()));
  }

  async #get(url, read) {
    for (let attempt = 1; ; attempt++) {
      await this.#throttle();
      const outcome = await this.#attempt(url, read);
      if (!outcome.error) return outcome.value;
      if (!outcome.retryable || attempt >= this.#maxAttempts) throw outcome.error;

      const delayMs = outcome.retryAfterMs ?? this.#retryDelayMs * 2 ** (attempt - 1);
      this.#log(`  ${outcome.reason}; retrying in ${Math.round(delayMs / 1000)}s`);
      await sleep(delayMs);
    }
  }

  async #attempt(url, read) {
    let response;
    try {
      response = await this.#fetch(url, { headers: { 'User-Agent': 'how-rich-are-you data updater' } });
      if (response.ok) return { value: await read(response) };
    } catch (error) {
      const reason = error.cause?.code ?? error.message;
      return { error: new Error(`GET ${url} failed: ${reason}`), retryable: true, reason };
    }

    await response.body?.cancel(); // an unread body keeps the connection (and the process) alive
    const retryAfterSeconds = Number(response.headers.get('retry-after'));
    return {
      error: new Error(`GET ${url} failed: HTTP ${response.status}`),
      retryable: RETRYABLE_STATUS.has(response.status),
      reason: `HTTP ${response.status}`,
      retryAfterMs: retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : undefined,
    };
  }

  async #throttle() {
    const wait = this.#lastRequestAt + this.#minIntervalMs - Date.now();
    if (wait > 0) await sleep(wait);
    this.#lastRequestAt = Date.now();
  }
}
