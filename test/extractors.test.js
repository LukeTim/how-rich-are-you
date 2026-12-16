import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractEarnings, parseAsheLocalAuthorities, parseAsheSheet } from '../scripts/extractors/earnings.js';
import { extractRegionalQuintileShares } from '../scripts/extractors/hbai.js';
import { extractHouseholdIncome } from '../scripts/extractors/householdIncome.js';
import { parseAgeBand, parseMoneyAmount, parseMoneyBand } from '../scripts/extractors/labels.js';
import { extractWealth } from '../scripts/extractors/wealth.js';

/** An in-memory stand-in for XlsxWorkbook and OdsWorkbook. */
const fakeWorkbook = (sheets) => ({ sheetNames: Object.keys(sheets), sheet: (name) => sheets[name] });

describe('label parsers', () => {
  it('parses age bands, ignoring footnote letters', () => {
    assert.deepEqual(parseAgeBand('    16-17b'), { label: '16-17', minAge: 16, maxAge: 17 });
    assert.deepEqual(parseAgeBand('60+'), { label: '60+', minAge: 60, maxAge: null });
    assert.deepEqual(parseAgeBand('25 to 34'), { label: '25-34', minAge: 25, maxAge: 34 });
    assert.deepEqual(parseAgeBand('Under 16'), { label: 'Under 16', minAge: 0, maxAge: 15 });
    assert.equal(parseAgeBand('All persons'), null);
  });

  it('parses money amounts and bands', () => {
    assert.equal(parseMoneyAmount('£85,000'), 85_000);
    assert.equal(parseMoneyAmount('£1 million'), 1_000_000);
    assert.deepEqual(parseMoneyBand('Less than £20,000'), { lower: null, upper: 20_000 });
    assert.deepEqual(parseMoneyBand('£500,000\r\nbut\r\n< £1 million'), { lower: 500_000, upper: 1_000_000 });
    assert.deepEqual(parseMoneyBand('£1 million or more'), { lower: 1_000_000, upper: null });
    assert.equal(parseMoneyBand('All households'), null);
  });
});

const asheSheet = (title, rows) => [
  [title],
  [],
  ['Description', 'Code', '(thousand)', 'Median', 'change', 'Mean', 'change', 10, 20, 25, 30, 40, 60, 70, 75, 80, 90],
  ...rows,
  ['Source: Annual Survey of Hours and Earnings, Office for National Statistics.'],
];
const asheRow = (description, code, median, scale = 1) =>
  [description, code, 100, median, 1, median * 1.2, 1, ...[0.4, 0.6, 0.7, 0.75, 0.88, 1.15, 1.35, 1.48, 1.6, 2.1].map((m) => median * m * scale)];

describe('ASHE extraction', () => {
  it('reads percentile points, adding the median and skipping suppressed values', () => {
    const rows = parseAsheSheet(asheSheet('Table 6.7a Annual pay - Gross 2026', [
      asheRow('    18-21', '', 20_000),
      ['    16-17b', '', 'x', 'x', null, 'x', null, 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x'],
      ['Not Classified', '', ':', null],
    ]));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].description, '18-21');
    assert.equal(rows[0].distribution.percentiles.length, 11);
    assert.deepEqual(rows[0].distribution.percentiles[5], [50, 20_000]);
  });

  it('builds national, age and region distributions for each work pattern', () => {
    const sheets = (rows) => fakeWorkbook(Object.fromEntries(
      ['All', 'Full-Time', 'Part-Time'].map((name) => [name, asheSheet('Table X Annual pay - Gross (£) - United Kingdom 2026', rows)]),
    ));
    const earnings = extractEarnings({
      national: sheets([asheRow('All Employees', '', 34_000)]),
      byAge: sheets([asheRow('    30-39', '', 38_000), asheRow('    60+', '', 27_000)]),
      byRegion: sheets([asheRow('London ', "'E12000007", 50_000), asheRow('Westminster', "'E09000033", 60_000), asheRow('East ', "'E12000006", 43_000)]),
    });

    assert.equal(earnings.year, 2026);
    assert.equal(earnings.workPatterns['full-time'].median, 34_000);
    assert.deepEqual(earnings.byAge.all.map(({ label, maxAge }) => [label, maxAge]), [['30-39', 39], ['60+', null]]);
    assert.deepEqual(Object.keys(earnings.byRegion.all), ['E12000007', 'E12000006']);
    assert.deepEqual(earnings.localAuthorities, [{ code: 'E09000033', name: 'Westminster', region: 'E12000007' }]);
    assert.deepEqual(Object.keys(earnings.byLocalAuthority), ['full-time', 'part-time'], 'the work patterns the form offers');
    assert.deepEqual(Object.keys(earnings.byLocalAuthority['full-time']), ['E09000033']);
    assert.deepEqual(earnings.byLocalAuthority['full-time'].E09000033.percentiles[5], [50, 60_000]);
  });

  it('lists local authorities under the region the table gives them, with plain names', () => {
    const rows = asheSheet('Table 8.7a Annual pay - Gross (£) - For all employee jobs: United Kingdom, 2026', [
      ['United Kingdom ', "'K02000001", 100, 40_000],
      ['England', "'E92000001", 100, 41_000],
      ['North East ', "'E12000001", 100, 37_000],
      ['Darlington UA', "'E06000005", 100, 38_000],
      ['Tyne and Wear Met County', "'E11000007", 100, 37_000],
      ['  Gateshead', "'E08000037", 100, 'x'],
      ['South West ', "'E12000009", 100, 39_000],
      ['Bristol, City of UA', "'E06000023", 100, 40_000],
      ['Wales / Cymru', "'W92000004", 100, 36_000],
      ['Cardiff / Caerdydd', "'W06000015", 100, 39_000],
    ]);
    assert.deepEqual(parseAsheLocalAuthorities(rows), [
      { code: 'E06000005', name: 'Darlington', region: 'E12000001' },
      { code: 'E08000037', name: 'Gateshead', region: 'E12000001' },
      { code: 'E06000023', name: 'Bristol', region: 'E12000009' },
      { code: 'W06000015', name: 'Cardiff', region: 'W92000004' },
    ]);
    const orphan = asheSheet('Table 8.7a', [['Darlington UA', "'E06000005", 100, 38_000]]);
    assert.throws(() => parseAsheLocalAuthorities(orphan), /before any region/);
  });
});

describe('household income extraction', () => {
  const workbook = fakeWorkbook({
    'Table 1': [
      ['Table 1: Timeseries of mean and median equivalised household disposable income, 1977-2024/25, UK'],
      [null, 'All people', null, 'Non-retired'],
      ['Year', 'Mean', 'Median', 'Mean', 'Median'],
      ['2023/24', 44_000, 37_800, 46_000, 39_800],
      ['2024/25', 45_602, 39_159, 47_240, 40_840],
      ['Back to index'],
    ],
    'Table 3': [
      ['Table 3: Timeseries of decile points of median equivalised disposable household income, 1977-2024/25, UK'],
      ['Year', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', 'All Individuals'],
      [1977, 1, 2, 3, 4, 5, 6, 7, 8, 9, 5],
      ['2024/25', 18_328, 24_133, 29_121, 34_147, 39_159, 45_161, 52_456, 61_242, 76_999, 39_159],
    ],
    'Table 10': [
      ['Table 10: S80/S20 ratio, P90/P10 ratio, Palma ratio, Gini coefficient and Top 1% of individuals, 1977- 2024/25, UK '],
      ['Year', 'S80/S20', 'P90/P10', 'Palma', 'Gini', 'Top 1%'],
      [1977, 3.6, 3.1, 0.9, 25.5, '-'],
      ['2024/25', 5.6, 4.2, 1.3, 32.7, 6.2],
    ],
    'Table 7': [
      ['Table 7: Mean and median equivalised disposable household income by age of individual, 2001/2002 to 2024/25, UK (2024/25 prices)'],
      ['£ per year ( 2024/25 prices)'],
      [null, '0 to 17', null, '18 to 24', null, '85+', null],
      ['Year', 'Mean', 'Median', 'Mean', 'Median', 'Mean', 'Median'],
      ['2023/24', 1, 1, 1, 1, 1, 1],
      ['2024/25', 39_027, 34_119, 44_651, 37_327, 39_165, 33_287],
      ['Back to index'],
    ],
  });
  const regions = fakeWorkbook({
    '3_2db_BHC': [
      ['Table 3.2db (BHC): Quintile distribution of income for individuals by various family and household characteristics, United Kingdom'],
      ['Source: FRS 2024/25'],
      [null, 'Bottom quintile', 'Second quintile', 'Middle quintile', 'Fourth quintile', 'Top quintile', null, 'All individuals (millions)'],
      ['Tenure'],
      ['  Owners ', 15, 16, 19, 23, 27, null, 43.8],
      ['Region/Country (3-year average)'],
      ['  England', 19.9, 19.9, 19.8, 19.7, 20.7, null, 57.1],
      ['     North East', 23.686, 22.725, 21.421, 19.592, 12.576, null, 2.7],
      ['     London', 18.27, 17.08, 15.0, 17.73, 31.92, null, 9.1],
      ['         Inner', 16.9, 17.8, 12.2, 16.9, 36.2, null, 2.9],
      ['  Scotland', 19.99, 20.23, 19.22, 22.36, 18.2, null, 5.4],
      ['All individuals (millions=100%)', 20, 20, 20, 20, 20, null, 68.2],
    ],
  });

  it('maps decile-group columns to percentile points from the latest year', () => {
    const income = extractHouseholdIncome({ reference: workbook, regions });
    assert.equal(income.period, '2024/25');
    assert.deepEqual(income.distribution.percentiles[0], [10, 18_328]);
    assert.deepEqual(income.distribution.percentiles[8], [90, 76_999]);
    assert.equal(income.distribution.median, 39_159);
    assert.equal(income.distribution.mean, 45_602);
    assert.deepEqual(income.facts, { giniCoefficient: 32.7, top1PercentIncomeShare: 6.2, p90p10Ratio: 4.2 });
  });

  it('reads the latest mean and median for each age band', () => {
    const { byAge } = extractHouseholdIncome({ reference: workbook, regions });
    assert.deepEqual(byAge, [
      { label: '0-17', minAge: 0, maxAge: 17, mean: 39_027, median: 34_119 },
      { label: '18-24', minAge: 18, maxAge: 24, mean: 44_651, median: 37_327 },
      { label: '85+', minAge: 85, maxAge: null, mean: 39_165, median: 33_287 },
    ]);
  });

  it('reads each region’s share of people in each UK income quintile', () => {
    const { byRegion, period } = extractRegionalQuintileShares(regions);
    assert.equal(period, '2022/23 to 2024/25');
    assert.deepEqual(Object.keys(byRegion), ['E12000001', 'E12000007', 'S92000003']); // not England, nor Inner London
    assert.deepEqual(byRegion.E12000001.quintileShares, [23.69, 22.73, 21.42, 19.59, 12.58]);
  });
});

describe('wealth extraction', () => {
  const periods = [null, null, '(2)\r\nApril 2018\r\nto\r\nMarch 2020', 'April 2020\r\nto\r\nMarch 2022'];
  const bandLabels = ['Less than £20,000', '£20,000 but < £1 million', '£1 million or more'];
  const section = (title, rows) => rows.map(([label, ...values], i) => [i === 0 ? title : null, label, ...values]);

  const workbook = fakeWorkbook({
    'Table 2.2': [
      ['Table 2.2: Aggregate household total wealth and components by total wealth deciles (1)'],
      [],
      periods,
      ...section('Aggregate total wealth\r\n(£ millions)', Array.from({ length: 10 }, (_, i) => [`Total Wealth Decile ${i + 1}`, 0, i + 1])),
      ['Source: Office for National Statistics, Wealth and Assets Survey'],
    ],
    'Table 2.5': [
      ['Table 2.5: Household total wealth (banded), summary statistics (1) (2) (3)'],
      [],
      periods,
      ...section('Total Wealth\r\n25th percentile point (£)', [[bandLabels[0], 0, 3_000], [bandLabels[1], 0, 100_000], [bandLabels[2], 0, 1_200_000], ['All households', 0, 70_000]]),
      ...section('Total Wealth\r\n50th percentile point - median (£)', [[bandLabels[0], 0, 8_000], [bandLabels[1], 0, 300_000], [bandLabels[2], 0, 1_400_000], ['All households', 0, 290_000]]),
      ...section('Total Wealth\r\n75th percentile point (£)', [[bandLabels[0], 0, 15_000], [bandLabels[1], 0, 600_000], [bandLabels[2], 0, 1_900_000], ['All households', 0, 660_000]]),
      ...section('Weighted Frequency', [[bandLabels[0], 0, 2_000], [bandLabels[1], 0, 6_000], [bandLabels[2], 0, 2_000], ['All households', 0, 10_000]]),
      ['Source: Office for National Statistics, Wealth and Assets Survey'],
      ['1: Total wealth relates to total for the household.'],
    ],
    'Table 2.8': [
      ['Table 2.8: Distribution of household total wealth, by region (1) (2) (3)'],
      [],
      periods,
      ...section('Total Wealth\r\n25th percentile point (£)', [['London', 0, 30_000], ['    All England Regions', 0, 1], ['Great Britain', 0, 1]]),
      ...section('Total Wealth\r\n50th percentile point - median (£)', [['London', 0, 240_000]]),
      ...section('Total Wealth\r\n75th percentile point (£)', [['London', 0, 790_000]]),
    ],
    'Table 2.11': [
      ['Table 2.11: Individuals by age, by household total wealth (1) (2) (3) (4)'],
      [],
      [null, null, 'Less than £20,000', '£1 million or more', '£20,000\r\nbut\r\n< £1 million', 'Unweighted Total'],
      ['April 2018 to March 2020', '16-24', 50, 10, 40, 999],
      ['April 2020 to March 2022', '16-24', 30, 20, 50, 999],
      [null, '65+', 10, 30, 60, 999],
      [null, 'All persons', 20, 20, 60, 999],
      ['1: Total wealth relates to total for the household. Therefore tables show individuals'],
    ],
  });

  const wealth = extractWealth({ totalWealth: workbook });

  it('reads the latest survey period', () => {
    assert.equal(wealth.period, 'April 2020 to March 2022');
  });

  it('reads bands, their quartiles and household shares', () => {
    assert.deepEqual(wealth.bands.map(({ lower, upper }) => [lower, upper]), [[null, 20_000], [20_000, 1_000_000], [1_000_000, null]]);
    assert.deepEqual(wealth.bands[2].quartiles, [[25, 1_200_000], [50, 1_400_000], [75, 1_900_000]]);
    assert.deepEqual(wealth.households.bandShares, [20, 60, 20]);
    assert.deepEqual(wealth.households.quartiles, [[25, 70_000], [50, 290_000], [75, 660_000]]);
  });

  it('matches age-table columns to bands by their thresholds, not position', () => {
    assert.deepEqual(wealth.byAge.map(({ label }) => label), ['16-24', '65+']);
    assert.deepEqual(wealth.byAge[0].bandShares, [30, 50, 20]);
  });

  it('reads regional quartiles for known regions only', () => {
    assert.deepEqual(wealth.byRegion, { E12000007: { quartiles: [[25, 30_000], [50, 240_000], [75, 790_000]] } });
  });

  it('converts decile aggregates to shares of all wealth', () => {
    assert.equal(wealth.decileShares.length, 10);
    assert.equal(wealth.decileShares[9].toFixed(2), (1000 / 55).toFixed(2));
  });
});
