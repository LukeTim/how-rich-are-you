import { regionCodeFromLabel, regionName } from '../../src/config/regions.js';
import { parseAgeBand } from './labels.js';
import { cleanText, requireRowIndex, toNumber } from './table.js';

/** Worksheet names used by every ASHE table workbook, by work pattern. */
const WORK_PATTERN_SHEETS = Object.freeze({
  all: 'All',
  'full-time': 'Full-Time',
  'part-time': 'Part-Time',
});

/** The work patterns the app compares local pay by: the form asks for full-time or part-time. */
const LOCAL_WORK_PATTERNS = Object.freeze(['full-time', 'part-time']);

/** Regions need enough points to draw their own curve; local authorities borrow their region's. */
const MIN_POINTS = 3;

/** GSS codes of local authorities: English unitary authorities, districts, metropolitan districts and London boroughs; Welsh and Scottish council areas. */
const LOCAL_AUTHORITY_CODE = /^(E0[6-9]|W06|S12)\d{6}$/;

/** ASHE prefixes some codes with an apostrophe, so spreadsheets keep them as text. */
const cleanCode = (cell) => String(cell ?? '').replace(/^'/, '').trim();

/** "Kingston upon Hull UA" -> "Kingston upon Hull"; "Bristol, City of UA" -> "Bristol"; "Cardiff / Caerdydd" -> "Cardiff". */
const localAuthorityName = (description) =>
  cleanText(description).split(' / ')[0].replace(/\s+UA$/, '').replace(/, (City|County) of$/, '');

function headerRowIndex(rows) {
  return requireRowIndex(rows, (row) => cleanText(row[0]) === 'Description', 'ASHE header row');
}

/**
 * Reads one ASHE worksheet ("Annual pay - Gross") into rows of percentile points.
 * @returns {Array<{description: string, code: string, distribution: object}>}
 */
export function parseAsheSheet(rows) {
  const headerIndex = headerRowIndex(rows);
  const header = rows[headerIndex];
  const medianColumn = header.indexOf('Median');
  const meanColumn = header.indexOf('Mean');
  const percentileColumns = header.flatMap((heading, column) => (typeof heading === 'number' ? [[heading, column]] : []));

  return rows.slice(headerIndex + 1).flatMap((row) => {
    const median = toNumber(row[medianColumn]);
    if (typeof row[0] !== 'string' || median === null) return [];

    const percentiles = [[50, median]];
    for (const [percentile, column] of percentileColumns) {
      const value = toNumber(row[column]);
      if (value !== null) percentiles.push([percentile, value]);
    }
    percentiles.sort((a, b) => a[0] - b[0]);

    return [{
      description: row[0].trim(),
      code: cleanCode(row[1]),
      distribution: { percentiles, median, mean: toNumber(row[meanColumn]) },
    }];
  });
}

/**
 * The local authorities in ASHE table 8, each with the region it is listed
 * under: the table gives each region, then the counties and authorities in it.
 * @returns {Array<{code: string, name: string, region: string}>}
 */
export function parseAsheLocalAuthorities(rows) {
  let region = null;
  return rows.slice(headerRowIndex(rows) + 1).flatMap((row) => {
    const code = cleanCode(row[1]);
    if (regionName(code)) region = code;
    if (!LOCAL_AUTHORITY_CODE.test(code)) return [];
    if (!region) throw new Error(`ASHE lists local authority ${code} before any region`);
    return [{ code, name: localAuthorityName(row[0]), region }];
  });
}

function referenceYear(rows) {
  const match = cleanText(rows[0]?.[0] ?? '').match(/(\d{4})\s*$/);
  if (!match) throw new Error('Could not read the ASHE reference year from the table title');
  return Number(match[1]);
}

const usable = ({ distribution }) => distribution.percentiles.length >= MIN_POINTS;

function mapWorkPatterns(workbook, mapRows, patterns = Object.keys(WORK_PATTERN_SHEETS)) {
  return Object.fromEntries(patterns.map((pattern) => [pattern, mapRows(parseAsheSheet(workbook.sheet(WORK_PATTERN_SHEETS[pattern])))]));
}

/**
 * Builds the earnings section from ASHE tables 1 (UK), 6 (age group) and
 * 8 (region and local authority of residence), using each workbook's
 * "Annual pay - Gross" table. Local authorities keep only their published
 * percentiles: the app fills in the rest from their region's curve.
 */
export function extractEarnings({ national, byAge, byRegion }) {
  const titleRows = national.sheet(WORK_PATTERN_SHEETS.all);

  return {
    year: referenceYear(titleRows),
    measure: 'Gross annual pay, employees in the same job for more than a year',
    geography: 'United Kingdom',
    workPatterns: mapWorkPatterns(national, (rows) => rows.filter(usable)[0]?.distribution ?? null),
    byAge: mapWorkPatterns(byAge, (rows) =>
      rows.filter(usable).flatMap(({ description, distribution }) => {
        const band = parseAgeBand(description);
        return band ? [{ ...band, distribution }] : [];
      }),
    ),
    byRegion: mapWorkPatterns(byRegion, (rows) =>
      Object.fromEntries(
        rows.filter(usable).flatMap(({ code, description, distribution }) =>
          // Local authorities share the sheet, so require the GSS code to agree with the name.
          regionCodeFromLabel(description) === code ? [[code, distribution]] : [],
        ),
      ),
    ),
    localAuthorities: parseAsheLocalAuthorities(byRegion.sheet(WORK_PATTERN_SHEETS.all)),
    byLocalAuthority: mapWorkPatterns(
      byRegion,
      (rows) =>
        Object.fromEntries(
          rows.filter(({ code }) => LOCAL_AUTHORITY_CODE.test(code)).map(({ code, distribution }) => [code, { percentiles: distribution.percentiles }]),
        ),
      LOCAL_WORK_PATTERNS,
    ),
  };
}
