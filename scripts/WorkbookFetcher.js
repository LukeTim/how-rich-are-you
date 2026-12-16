import { openWorkbook } from './lib/openWorkbook.js';
import { ZipArchive } from './lib/ZipArchive.js';

/**
 * @typedef {object} WorkbookSpec Where to find one spreadsheet.
 * @property {string} publisher key of the publisher client to ask, e.g. "ons"
 * @property {*} release        what that client needs to find the newest release
 * @property {RegExp} [file]    picks the download from the release
 * @property {RegExp} [entry]   picks the spreadsheet inside a .zip download
 */

/**
 * Fetches the newest release of a dataset from its publisher and opens the
 * spreadsheet in it, unpacking it first when it comes in a .zip.
 */
export class WorkbookFetcher {
  #publishers;
  #log;

  /**
   * @param {Record<string, {latestRelease(locator: *): Promise<object>, download(url: string): Promise<Buffer>}>} publishers
   *   clients keyed by the names used in WorkbookSpec.publisher
   */
  constructor(publishers, { log = () => {} } = {}) {
    this.#publishers = publishers;
    this.#log = log;
  }

  /**
   * @param {WorkbookSpec} spec
   * @returns {Promise<{workbook: {sheetNames: string[], sheet(name: string): Array<Array<*>>}, source: object}>}
   */
  async fetch({ publisher, release: locator, file = /\.(xlsx|ods|zip)$/i, entry }) {
    const client = this.#publishers[publisher];
    if (!client) throw new Error(`Unknown publisher "${publisher}"`);

    const release = await client.latestRelease(locator);
    const download = release.files.find(({ name }) => file.test(name));
    if (!download) throw new Error(`No file matching ${file} in ${release.pageUrl}`);

    this.#log(`  ${release.title}${release.edition ? ` — ${release.edition}` : ''} (${download.name})`);
    const bytes = await client.download(download.url);
    const { workbookBytes, workbookName } = this.#unpack(bytes, download.name, entry);

    return {
      workbook: openWorkbook(workbookBytes, workbookName),
      source: {
        title: release.title,
        edition: release.edition,
        releaseDate: release.releaseDate,
        pageUrl: release.pageUrl,
        fileUrl: download.url,
        table: workbookName,
      },
    };
  }

  #unpack(bytes, fileName, entry) {
    if (!/\.zip$/i.test(fileName)) return { workbookBytes: bytes, workbookName: fileName };

    const archive = new ZipArchive(bytes);
    const workbookName = archive.fileNames.find((name) => entry?.test(name));
    if (!workbookName) throw new Error(`No workbook matching ${entry} inside ${fileName}`);
    return { workbookBytes: archive.read(workbookName), workbookName };
  }
}
