import { regionCodeFromLabel } from '../../src/config/regions.js';
import { cleanText, findSheetByTitle, requireRowIndex, toNumber } from './table.js';

const QUINTILE_HEADINGS = [/^bottom quintile$/i, /^second quintile$/i, /^middle quintile$/i, /^fourth quintile$/i, /^top quintile$/i];

/** "Source: FRS 2024/25" with "(3-year average)" -> "2022/23 to 2024/25". */
function averagedPeriod(rows, sectionHeading) {
  const year = rows.slice(0, 10).flat().map((cell) => String(cell ?? '').match(/\b(\d{4})\/(\d{2})\b/)).find(Boolean);
  if (!year) return null;
  const years = Number(sectionHeading.match(/(\d+)-year average/i)?.[1] ?? 1);
  const first = Number(year[1]) - (years - 1);
  return years > 1 ? `${first}/${String(first + 1).slice(2)} to ${year[0]}` : year[0];
}

/**
 * Reads DWP's Households Below Average Income table "Quintile distribution of
 * income for individuals by various family and household characteristics"
 * (before housing costs): for each region and nation, the percentage of its
 * people in each fifth of the UK income distribution, poorest first.
 *
 * @returns {{period: string|null, byRegion: Record<string, {quintileShares: number[]}>}}
 */
export function extractRegionalQuintileShares(workbook) {
  const rows = findSheetByTitle(workbook, /\(BHC\): Quintile distribution of income for individuals/i, { containing: /^region/i });

  const headerIndex = requireRowIndex(rows, (row) => row.some((cell) => QUINTILE_HEADINGS[0].test(cleanText(String(cell ?? '')))), 'the quintile header row');
  const columns = QUINTILE_HEADINGS.map((heading) => rows[headerIndex].findIndex((cell) => heading.test(cleanText(String(cell ?? '')))));
  if (columns.includes(-1)) throw new Error('The quintile table is missing a quintile column');

  const regionIndex = requireRowIndex(rows, (row) => /^region/i.test(cleanText(String(row[0] ?? ''))), 'the region section', headerIndex);
  const byRegion = {};
  for (const row of rows.slice(regionIndex + 1)) {
    const shares = columns.map((column) => toNumber(row[column]));
    if (shares.includes(null) || /^all individuals/i.test(cleanText(String(row[0] ?? '')))) break; // end of the region section
    const code = regionCodeFromLabel(cleanText(row[0]));
    if (code) byRegion[code] = { quintileShares: shares.map((share) => Math.round(share * 100) / 100) };
  }
  if (!Object.keys(byRegion).length) throw new Error('No regions found in the quintile table');

  return { period: averagedPeriod(rows, cleanText(rows[regionIndex][0])), byRegion };
}
