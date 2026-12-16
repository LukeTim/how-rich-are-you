const DEFAULT_BASE_URL = 'https://www.gov.uk';

/**
 * Finds statistics releases on GOV.UK (where DWP and other departments
 * publish) through its content API: `/api/content<page path>` lists a
 * collection's documents, and each release's attachments.
 */
export class GovUkClient {
  #http;
  #baseUrl;

  /** @param {{http: import('../lib/HttpClient.js').HttpClient, baseUrl?: string}} options */
  constructor({ http, baseUrl = DEFAULT_BASE_URL }) {
    this.#http = http;
    this.#baseUrl = baseUrl;
  }

  /**
   * @param {{collection: string, title: RegExp}} locator
   *   the collection's path, and a pattern for the titles of its releases
   * @returns {Promise<import('./OnsWebsiteClient.js').Release>} the most recently published matching release
   */
  async latestRelease({ collection, title }) {
    const page = await this.#http.getJson(`${this.#baseUrl}/api/content${collection}`);
    const [latest] = (page.links?.documents ?? [])
      .filter((document) => title.test(document.title))
      .sort((a, b) => String(b.public_updated_at).localeCompare(String(a.public_updated_at)));
    if (!latest) throw new Error(`No release matching ${title} in ${collection}`);

    const release = await this.#http.getJson(`${this.#baseUrl}/api/content${latest.base_path}`);
    return {
      title: release.title,
      edition: null,
      releaseDate: release.first_published_at ?? release.public_updated_at ?? null,
      pageUrl: `${this.#baseUrl}${latest.base_path}`,
      files: (release.details?.attachments ?? [])
        .filter(({ url }) => url)
        .map(({ url }) => ({ name: decodeURIComponent(new URL(url, this.#baseUrl).pathname.split('/').pop()), url: new URL(url, this.#baseUrl).href })),
    };
  }

  /** @returns {Promise<Buffer>} */
  download(url) {
    return this.#http.getBytes(url);
  }
}
