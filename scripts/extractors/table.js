/**
 * Helpers for reading the human-oriented tables in official spreadsheets,
 * where cells hold footnote markers, line breaks and suppression symbols.
 */

/** Collapses whitespace (ONS headers contain line breaks) and trims. */
export function cleanText(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value;
}

/** Numbers pass through; suppression markers such as "x", ":", ".." or "-" become null. */
export function toNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function findRowIndex(rows, predicate, fromIndex = 0) {
  for (let i = fromIndex; i < rows.length; i++) {
    if (predicate(rows[i] ?? [], i)) return i;
  }
  return -1;
}

export function requireRowIndex(rows, predicate, description, fromIndex = 0) {
  const index = findRowIndex(rows, predicate, fromIndex);
  if (index === -1) throw new Error(`Could not find ${description}`);
  return index;
}

/**
 * Finds a worksheet by matching the title in its first cell and, when several
 * share a title pattern, a label in its first column.
 */
export function findSheetByTitle(workbook, titlePattern, { containing } = {}) {
  for (const name of workbook.sheetNames) {
    const rows = workbook.sheet(name);
    const title = cleanText(rows[0]?.[0]);
    if (typeof title !== 'string' || !titlePattern.test(title)) continue;
    if (!containing || rows.some((row) => containing.test(cleanText(String(row[0] ?? ''))))) return rows;
  }
  throw new Error(`No worksheet titled like ${titlePattern}${containing ? ` containing ${containing}` : ''}`);
}

/**
 * Splits a table into labelled sections. ONS tables put the section name in
 * column A on the section's first row only; the row label is in column B.
 * @returns {Array<{title: string, rows: Array<{label: string, cells: Array}>}>}
 */
export function readSections(rows, fromIndex) {
  const sections = [];
  for (const row of rows.slice(fromIndex)) {
    const sectionTitle = cleanText(row[0]);
    const label = cleanText(row[1]);
    if (sectionTitle) {
      if (!label) break; // footnotes and sources follow the data
      sections.push({ title: sectionTitle, rows: [] });
    }
    if (label && sections.length) sections.at(-1).rows.push({ label, cells: row });
  }
  return sections;
}

export function requireSection(sections, titlePattern) {
  const section = sections.find(({ title }) => titlePattern.test(title));
  if (!section) throw new Error(`No table section titled like ${titlePattern}`);
  return section;
}
