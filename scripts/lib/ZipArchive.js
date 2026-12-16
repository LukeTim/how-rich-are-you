import { inflateRawSync } from 'node:zlib';

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;

/**
 * Minimal read-only ZIP archive reader (no ZIP64, no encryption).
 * Enough for the .zip and .xlsx files that ONS publishes.
 */
export class ZipArchive {
  #buffer;
  #entries;

  /** @param {Buffer} buffer */
  constructor(buffer) {
    this.#buffer = buffer;
    this.#entries = this.#readCentralDirectory();
  }

  /** @returns {string[]} */
  get fileNames() {
    return [...this.#entries.keys()];
  }

  has(name) {
    return this.#entries.has(name);
  }

  /** @returns {Buffer} */
  read(name) {
    const entry = this.#entries.get(name);
    if (!entry) throw new Error(`Zip entry not found: ${name}`);

    const buf = this.#buffer;
    if (buf.readUInt32LE(entry.localHeaderOffset) !== LOCAL_FILE_HEADER) {
      throw new Error(`Corrupt local header for ${name}`);
    }
    const nameLength = buf.readUInt16LE(entry.localHeaderOffset + 26);
    const extraLength = buf.readUInt16LE(entry.localHeaderOffset + 28);
    const start = entry.localHeaderOffset + 30 + nameLength + extraLength;
    const data = buf.subarray(start, start + entry.compressedSize);

    if (entry.method === METHOD_STORED) return Buffer.from(data);
    if (entry.method === METHOD_DEFLATE) return inflateRawSync(data);
    throw new Error(`Unsupported compression method ${entry.method} for ${name}`);
  }

  readText(name) {
    return this.read(name).toString('utf8');
  }

  #readCentralDirectory() {
    const buf = this.#buffer;
    const eocd = this.#findEndOfCentralDirectory();
    const entryCount = buf.readUInt16LE(eocd + 10);
    let offset = buf.readUInt32LE(eocd + 16);

    const entries = new Map();
    for (let i = 0; i < entryCount; i++) {
      if (buf.readUInt32LE(offset) !== CENTRAL_DIRECTORY_ENTRY) {
        throw new Error('Corrupt zip central directory');
      }
      const nameLength = buf.readUInt16LE(offset + 28);
      const extraLength = buf.readUInt16LE(offset + 30);
      const commentLength = buf.readUInt16LE(offset + 32);
      const name = buf.toString('utf8', offset + 46, offset + 46 + nameLength);
      entries.set(name, {
        method: buf.readUInt16LE(offset + 10),
        compressedSize: buf.readUInt32LE(offset + 20),
        localHeaderOffset: buf.readUInt32LE(offset + 42),
      });
      offset += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
  }

  #findEndOfCentralDirectory() {
    const buf = this.#buffer;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
      if (buf.readUInt32LE(i) === END_OF_CENTRAL_DIRECTORY) return i;
    }
    throw new Error('Not a zip file: end of central directory not found');
  }
}
