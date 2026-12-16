import { extractRegionalQuintileShares } from './hbai.js';
import { parseAgeBand } from './labels.js';
import { cleanText, findSheetByTitle, requireRowIndex, toNumber } from './table.js';

const isYear = (value) => typeof value === 'number' || /^\d{4}(\/\d{2})?$/.test(cleanText(String(value ?? '')));

/** Reads a "Year | ..." time-series sheet: its header and its most recent row. */
function latestRow(rows) {
  const headerIndex = requireRowIndex(rows, (row) => cleanText(row[0]) === 'Year', 'the "Year" header row');
  const dataRows = rows.slice(headerIndex + 1).filter((row) => isYear(row[0]));
  if (!dataRows.length) throw new Error('Time series has no data rows');
  const header = rows[headerIndex].map(cleanText);
  const latest = dataRows.at(-1);
  return { period: String(latest[0]), valueOf: (heading) => toNumber(latest[header.indexOf(heading)]), header, headerIndex, latest };
}

/**
 * The decile-points table labels each column by the decile group whose lower
 * boundary it gives: "2nd" is the boundary between the 1st and 2nd decile, i.e. P10.
 */
function decilePoints(rows) {
  const { period, header, latest, valueOf } = latestRow(rows);
  const percentiles = header.flatMap((heading, column) => {
    const match = String(heading ?? '').match(/^(\d+)(st|nd|rd|th)$/);
    const value = toNumber(latest[column]);
    return match && value !== null ? [[(Number(match[1]) - 1) * 10, value]] : [];
  });
  return { period, percentiles, median: valueOf('All Individuals') };
}

/**
 * The by-age table has a row of age bands ("0 to 17", "18 to 24", ... "85+")
 * above its "Year | Mean | Median | Mean | Median ..." header; each band spans
 * its Mean and Median columns.
 */
function averagesByAge(rows) {
  const { header, headerIndex, latest } = latestRow(rows);
  const bandRow = rows[headerIndex - 1] ?? [];
  const bands = [];
  header.forEach((heading, column) => {
    const band = parseAgeBand(cleanText(String(bandRow[column] ?? '')));
    if (band) bands.push({ ...band, mean: null, median: null });
    const current = bands.at(-1);
    if (current && /^(mean|median)$/i.test(heading)) current[heading.toLowerCase()] = toNumber(latest[column]);
  });
  if (!bands.length) throw new Error('No age bands found in the income-by-age table');
  return bands.filter(({ median }) => median !== null);
}

/**
 * Builds the household income section from the ONS "Effects of taxes and
 * benefits on household income: disposable income estimate" reference tables,
 * plus DWP's regional table (see hbai.js).
 */
export function extractHouseholdIncome({ reference, regions }) {
  const deciles = decilePoints(findSheetByTitle(reference, /decile points of .*disposable household income/i));
  const averages = latestRow(findSheetByTitle(reference, /mean and median equivalised household disposable income/i));
  const inequality = latestRow(findSheetByTitle(reference, /gini coefficient and top 1%/i));
  const byAge = averagesByAge(findSheetByTitle(reference, /equivalised disposable household income by age of individual/i));
  const regional = extractRegionalQuintileShares(regions);

  return {
    period: deciles.period,
    measure: 'Equivalised household disposable income of individuals',
    geography: 'United Kingdom',
    distribution: {
      percentiles: deciles.percentiles,
      median: deciles.median,
      mean: averages.valueOf('Mean'),
    },
    facts: {
      giniCoefficient: inequality.valueOf('Gini'),
      top1PercentIncomeShare: inequality.valueOf('Top 1%'),
      p90p10Ratio: inequality.valueOf('P90/P10'),
    },
    byAge,
    byRegion: regional.byRegion,
    regionPeriod: regional.period,
  };
}
