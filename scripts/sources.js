import { extractEarnings } from './extractors/earnings.js';
import { extractHouseholdIncome } from './extractors/householdIncome.js';
import { extractWealth } from './extractors/wealth.js';

const EARNINGS = '/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets';
const INCOME_AND_WEALTH = '/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets';

/** A workbook from an ONS dataset page. */
const ons = (datasetPath, options) => ({ publisher: 'ons', release: datasetPath, ...options });

/** A workbook from the newest GOV.UK release in a collection whose title matches. */
const govUk = (collection, title, options) => ({ publisher: 'govUk', release: { collection, title }, ...options });

/**
 * Every section of the data snapshot: which workbooks it needs and the
 * extractor that turns them into plain data. Add a section by adding an entry.
 */
export const SNAPSHOT_SECTIONS = Object.freeze([
  {
    key: 'earnings',
    workbooks: {
      national: ons(`${EARNINGS}/allemployeesashetable1`, { file: /\.zip$/i, entry: /Table 1\.7a\s+Annual pay - Gross/i }),
      byAge: ons(`${EARNINGS}/agegroupashetable6`, { file: /\.zip$/i, entry: /Table 6\.7a\s+Annual pay - Gross/i }),
      byRegion: ons(`${EARNINGS}/placeofresidencebylocalauthorityashetable8`, { file: /\.zip$/i, entry: /Table 8\.7a\s+Annual pay - Gross/i }),
    },
    extract: extractEarnings,
  },
  {
    key: 'householdIncome',
    workbooks: {
      reference: ons(`${INCOME_AND_WEALTH}/householddisposableincomeandinequality`, { file: /\.xlsx$/i }),
      // DWP's Households Below Average Income: where each region's people sit in the UK income distribution
      regions: govUk('/government/collections/households-below-average-income-hbai--2', /^Households below average income: for financial years ending/i, {
        file: /data[_-]?tables.*\.zip$/i,
        entry: /^population-hbai-detailed-breakdown-.*\.ods$/i,
      }),
    },
    extract: extractHouseholdIncome,
  },
  {
    key: 'wealth',
    workbooks: {
      totalWealth: ons(`${INCOME_AND_WEALTH}/totalwealthwealthingreatbritain`, { file: /\.xlsx$/i }),
    },
    extract: extractWealth,
  },
]);
