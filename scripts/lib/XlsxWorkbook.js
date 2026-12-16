import { ZipArchive } from './ZipArchive.js';
import { attribute, decodeXml } from './xml.js';

/** Concatenates every <t> run inside an XML fragment (handles rich text). */
function textRuns(fragment) {
  let text = '';
  for (const [, run] of fragment.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) text += run;
  return decodeXml(text);
}

/** "AB12" -> 27 (zero-based column index). */
function columnIndex(cellRef) {
  const letters = cellRef.match(/^[A-Z]+/)[0];
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return index - 1;
}

/**
 * Minimal read-only XLSX reader: yields each worksheet as a 2-D array of
 * cell values (strings, numbers, booleans or null). Formatting is ignored.
 */
export class XlsxWorkbook {
  #zip;
  #sharedStrings;
  #sheetPaths;
  #parsedSheets = new Map();

  /** @param {Buffer} buffer */
  constructor(buffer) {
    this.#zip = new ZipArchive(buffer);
    this.#sharedStrings = this.#readSharedStrings();
    this.#sheetPaths = this.#readSheetPaths();
  }

  /** @returns {string[]} */
  get sheetNames() {
    return [...this.#sheetPaths.keys()];
  }

  /** @returns {Array<Array<string|number|boolean|null>>} */
  sheet(name) {
    const path = this.#sheetPaths.get(name);
    if (!path) throw new Error(`Worksheet not found: "${name}". Available: ${this.sheetNames.join(', ')}`);
    if (!this.#parsedSheets.has(name)) this.#parsedSheets.set(name, this.#parseSheet(this.#zip.readText(path)));
    return this.#parsedSheets.get(name);
  }

  #readSharedStrings() {
    const path = 'xl/sharedStrings.xml';
    if (!this.#zip.has(path)) return [];
    const xml = this.#zip.readText(path);
    return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(([, item]) => textRuns(item));
  }

  #readSheetPaths() {
    const rels = this.#zip.readText('xl/_rels/workbook.xml.rels');
    const targets = new Map();
    for (const [tag] of rels.matchAll(/<Relationship\b[^>]*>/g)) {
      const target = attribute(tag, 'Target');
      targets.set(attribute(tag, 'Id'), target.startsWith('/') ? target.slice(1) : `xl/${target}`);
    }

    const workbook = this.#zip.readText('xl/workbook.xml');
    const paths = new Map();
    for (const [tag] of workbook.matchAll(/<sheet\b[^>]*>/g)) {
      paths.set(attribute(tag, 'name'), targets.get(attribute(tag, 'r:id')));
    }
    return paths;
  }

  #parseSheet(xml) {
    const rows = [];
    for (const [, rowAttrs, rowBody] of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const row = [];
      for (const [, cellAttrs, cellBody = ''] of rowBody.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        row[columnIndex(attribute(cellAttrs, 'r'))] = this.#cellValue(attribute(cellAttrs, 't'), cellBody);
      }
      rows[Number(attribute(rowAttrs, 'r')) - 1] = Array.from(row, (value) => value ?? null);
    }
    return Array.from(rows, (row) => row ?? []);
  }

  #cellValue(type, body) {
    if (type === 'inlineStr') return textRuns(body);
    const raw = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
    if (raw === undefined) return null;
    switch (type) {
      case 's': return this.#sharedStrings[Number(raw)];
      case 'str': return decodeXml(raw);
      case 'b': return raw === '1';
      case 'e': return null;
      default: return Number(raw);
    }
  }
}
