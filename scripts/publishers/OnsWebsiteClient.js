const DEFAULT_BASE_URL = 'https://www.ons.gov.uk';

/**
 * @typedef {object} Release One published edition of a dataset.
 * @property {string} title
 * @property {string|null} edition
 * @property {string|null} releaseDate ISO date
 * @property {string} pageUrl
 * @property {Array<{name: string, url: string}>} files
 */

/**
 * Finds dataset releases on the ONS website. Every ONS page has a
 * machine-readable twin at `<page>/data`, which lists a dataset's releases
 * and their downloadable files. The site rate-limits, so pass an HttpClient
 * that spaces requests out.
 */
export class OnsWebsiteClient {
  #http;
  #baseUrl;

  /** @param {{http: import('../lib/HttpClient.js').HttpClient, baseUrl?: string}} options */
  constructor({ http, baseUrl = DEFAULT_BASE_URL }) {
    this.#http = http;
    this.#baseUrl = baseUrl;
  }

  /**
   * @param {string} datasetPath e.g. "/employmentandlabourmarket/.../allemployeesashetable1"
   * @returns {Promise<Release>} the dataset's newest release
   */
  async latestRelease(datasetPath) {
    const landing = await this.#http.getJson(`${this.#baseUrl}${datasetPath}/data`);
    const latestUri = landing.datasets?.[0]?.uri;
    if (!latestUri) throw new Error(`No releases listed for ${datasetPath}`);

    const release = await this.#http.getJson(`${this.#baseUrl}${latestUri}/data`);
    return {
      title: landing.description?.title ?? release.description?.title ?? datasetPath,
      edition: release.description?.edition || null,
      releaseDate: release.description?.releaseDate ?? landing.description?.releaseDate ?? null,
      pageUrl: `${this.#baseUrl}${latestUri}`,
      files: (release.downloads ?? []).map(({ file }) => ({
        name: file,
        url: `${this.#baseUrl}/file?uri=${latestUri}/${file}`,
      })),
    };
  }

  /** @returns {Promise<Buffer>} */
  download(url) {
    return this.#http.getBytes(url);
  }
}
