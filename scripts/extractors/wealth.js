import { regionCodeFromLabel } from '../../src/config/regions.js';
import { parseAgeBand, parseMoneyBand } from './labels.js';
import { cleanText, findSheetByTitle, readSections, requireRowIndex, requireSection, toNumber } from './table.js';

const QUARTILE_SECTIONS = Object.freeze([
  [25, /25th percentile/i],
  [50, /50th percentile/i],
  [75, /75th percentile/i],
]);

/** Survey periods look like "April 2020 to March 2022", sometimes with a "(2)" footnote marker. */
const isPeriodLabel = (value) => /^(\(\d+\)\s*)?[a-z]+ \d{4} to [a-z]+ \d{4}/i.test(cleanText(String(value ?? '')));
const cleanPeriod = (value) => cleanText(String(value)).replace(/\(\d+\)/g, '').trim();
const bandKey = ({ lower, upper }) => `${lower}-${upper}`;

/** Finds the period header row of a WAS time-series table and its most recent column. */
function latestPeriodColumn(rows) {
  const headerIndex = requireRowIndex(rows, (row) => row.filter(isPeriodLabel).length > 1, 'the survey period header row');
  const header = rows[headerIndex];
  const column = header.findLastIndex(isPeriodLabel);
  return { headerIndex, column, period: cleanPeriod(header[column]) };
}

function percentShares(counts) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  return counts.map((count) => (count / total) * 100);
}

/** Table 2.5: share of households in each wealth band, and quartiles within each band. */
function readBandedSummary(rows) {
  const { headerIndex, column, period } = latestPeriodColumn(rows);
  const sections = readSections(rows, headerIndex + 1);
  const valueFor = (section, rowLabel) =>
    toNumber(section.rows.find(({ label }) => label.toLowerCase() === rowLabel.toLowerCase())?.cells[column]);

  const households = requireSection(sections, /^weighted frequency$/i).rows.filter(({ label }) => parseMoneyBand(label));
  const quartileSections = QUARTILE_SECTIONS.map(([percentile, pattern]) => [percentile, requireSection(sections, pattern)]);

  const bands = households.map(({ label }) => ({
    ...parseMoneyBand(label),
    quartiles: quartileSections.map(([percentile, section]) => [percentile, valueFor(section, label)]),
  }));

  return {
    period,
    bands,
    bandShares: percentShares(households.map(({ cells }) => toNumber(cells[column]))),
    quartiles: quartileSections.map(([percentile, section]) => [percentile, valueFor(section, 'All households')]),
  };
}

/** Table 2.11: for each age group, the % of people living in each household wealth band. */
function readBandSharesByAge(rows, bands) {
  const headerIndex = requireRowIndex(rows, (row) => row.some((cell) => parseMoneyBand(cleanText(cell ?? ''))), 'the wealth band header row');
  const bandColumns = new Map(
    rows[headerIndex].flatMap((cell, column) => {
      const band = cell ? parseMoneyBand(cleanText(cell)) : null;
      return band ? [[bandKey(band), column]] : [];
    }),
  );

  const latestBlock = rows.findLastIndex((row) => isPeriodLabel(row[0]));
  const byAge = [];
  for (const row of rows.slice(latestBlock)) {
    const ageBand = parseAgeBand(cleanText(row[1] ?? ''));
    if (!ageBand) break;
    byAge.push({ ...ageBand, bandShares: percentShares(bands.map((band) => toNumber(row[bandColumns.get(bandKey(band))]))) });
  }
  return byAge;
}

/** Table 2.8: wealth quartiles by region. */
function readQuartilesByRegion(rows) {
  const { headerIndex, column } = latestPeriodColumn(rows);
  const sections = readSections(rows, headerIndex + 1);
  const byRegion = {};
  for (const [percentile, pattern] of QUARTILE_SECTIONS) {
    for (const { label, cells } of requireSection(sections, pattern).rows) {
      const code = regionCodeFromLabel(label);
      const value = toNumber(cells[column]);
      if (code && value !== null) (byRegion[code] ??= { quartiles: [] }).quartiles.push([percentile, value]);
    }
  }
  return byRegion;
}

/** Table 2.2: share of all household wealth held by each wealth decile. */
function readDecileShares(rows) {
  const { headerIndex, column } = latestPeriodColumn(rows);
  const aggregate = requireSection(readSections(rows, headerIndex + 1), /^aggregate total wealth/i);
  return percentShares(aggregate.rows.map(({ cells }) => toNumber(cells[column])));
}

/**
 * Builds the wealth section from the ONS Wealth and Assets Survey
 * "Total wealth: wealth in Great Britain" reference tables.
 */
export function extractWealth({ totalWealth }) {
  const summary = readBandedSummary(findSheetByTitle(totalWealth, /household total wealth \(banded\)/i));

  return {
    period: summary.period,
    measure: 'Household total wealth (property, financial, physical and private pension wealth)',
    geography: 'Great Britain',
    bands: summary.bands,
    households: { bandShares: summary.bandShares, quartiles: summary.quartiles },
    byAge: readBandSharesByAge(findSheetByTitle(totalWealth, /individuals by age, by household total wealth/i), summary.bands),
    byRegion: readQuartilesByRegion(findSheetByTitle(totalWealth, /distribution of household total wealth, by region/i)),
    decileShares: readDecileShares(findSheetByTitle(totalWealth, /aggregate household total wealth and components by total wealth deciles/i)),
  };
}
