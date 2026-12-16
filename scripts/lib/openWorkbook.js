import { OdsWorkbook } from './OdsWorkbook.js';
import { XlsxWorkbook } from './XlsxWorkbook.js';

const READERS = Object.freeze([
  [/\.xlsx$/i, XlsxWorkbook],
  [/\.ods$/i, OdsWorkbook],
]);

/**
 * Opens a spreadsheet with the reader for its format. Every reader offers
 * `sheetNames` and `sheet(name)`, so extractors need not know which it was.
 */
export function openWorkbook(bytes, fileName) {
  const reader = READERS.find(([pattern]) => pattern.test(fileName))?.[1];
  if (!reader) throw new Error(`Unsupported spreadsheet format: ${fileName}`);
  return new reader(bytes);
}
