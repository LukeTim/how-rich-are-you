import { ZipArchive } from './ZipArchive.js';
import { attribute, decodeXml } from './xml.js';

const NUMERIC_TYPES = new Set(['float', 'percentage', 'currency']);

/** The text of a cell's paragraphs, with ODF space, tab and line-break markers expanded. */
function cellText(body) {
  const paragraphs = [...body.matchAll(/<text:(?:p|h)\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:(?:p|h)>)/g)].map(([, content = '']) =>
    content
      .replace(/<text:s\b([^>]*?)\/>/g, (_, attrs) => ' '.repeat(Number(attribute(attrs, 'text:c') ?? 1)))
      .replace(/<text:tab\b[^>]*\/>/g, '\t')
      .replace(/<text:line-break\b[^>]*\/>/g, '\n')
      .replace(/<[^>]+>/g, ''),
  );
  return decodeXml(paragraphs.join('\n'));
}

function cellValue(attrs, body) {
  const type = attribute(attrs, 'office:value-type');
  if (!type) return null;
  if (NUMERIC_TYPES.has(type)) return Number(attribute(attrs, 'office:value'));
  if (type === 'boolean') return attribute(attrs, 'office:boolean-value') === 'true';
  if (type === 'date') return attribute(attrs, 'office:date-value');
  return cellText(body);
}

/**
 * Appends `count` copies of `item`, deferring empty ones until something
 * non-empty follows: spreadsheets pad tables with thousands of blank rows and
 * columns, which are dropped rather than expanded.
 */
class TrimmedList {
  items = [];
  #pendingEmpty = 0;

  add(item, count, isEmpty, makeEmpty) {
    if (isEmpty) {
      this.#pendingEmpty += count;
      return;
    }
    for (; this.#pendingEmpty > 0; this.#pendingEmpty--) this.items.push(makeEmpty());
    for (let i = 0; i < count; i++) this.items.push(i === 0 ? item : structuredClone(item));
  }
}

/**
 * Minimal read-only OpenDocument spreadsheet (.ods) reader, with the same
 * interface as XlsxWorkbook: each sheet as a 2-D array of cell values
 * (strings, numbers, booleans or null). Formatting is ignored.
 */
export class OdsWorkbook {
  #tables = new Map();
  #parsedSheets = new Map();

  /** @param {Buffer} buffer */
  constructor(buffer) {
    const content = new ZipArchive(buffer).readText('content.xml');
    for (const [, attrs, body] of content.matchAll(/<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g)) {
      this.#tables.set(attribute(attrs, 'table:name'), body);
    }
  }

  /** @returns {string[]} */
  get sheetNames() {
    return [...this.#tables.keys()];
  }

  /** @returns {Array<Array<string|number|boolean|null>>} */
  sheet(name) {
    const body = this.#tables.get(name);
    if (body === undefined) throw new Error(`Worksheet not found: "${name}". Available: ${this.sheetNames.join(', ')}`);
    if (!this.#parsedSheets.has(name)) this.#parsedSheets.set(name, OdsWorkbook.#parseTable(body));
    return this.#parsedSheets.get(name);
  }

  static #parseTable(body) {
    const rows = new TrimmedList();
    for (const [, rowAttrs, rowBody = ''] of body.matchAll(/<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g)) {
      const row = OdsWorkbook.#parseRow(rowBody);
      rows.add(row, Number(attribute(rowAttrs, 'table:number-rows-repeated') ?? 1), row.length === 0, () => []);
    }
    return rows.items;
  }

  static #parseRow(body) {
    const cells = new TrimmedList();
    const cellPattern = /<table:(table-cell|covered-table-cell)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:\1>)/g;
    for (const [, , attrs, cellBody = ''] of body.matchAll(cellPattern)) {
      const value = cellValue(attrs, cellBody);
      cells.add(value, Number(attribute(attrs, 'table:number-columns-repeated') ?? 1), value === null, () => null);
    }
    return cells.items;
  }
}
