import { DistributionComparison } from './DistributionComparison.js';
import { grossAnnualPay, householdTakeHomeIncome, householdWealth } from './measures.js';
import { RegionalBreakdown } from './RegionalBreakdown.js';

export const SECTIONS = Object.freeze({
  pay: 'pay',
  householdIncome: 'household-income',
  wealth: 'wealth',
});

/**
 * @typedef {{earnings: import('../data/EarningsData.js').EarningsData,
 *            householdIncome: import('../data/HouseholdIncomeData.js').HouseholdIncomeData,
 *            wealth: import('../data/WealthData.js').WealthData}} Data
 */

/** Who you are compared with in a given region, for each section. Shared by the comparisons and the map. */
function regionalPopulations({ earnings, householdIncome, wealth }) {
  return {
    [SECTIONS.pay]: (profile, region) => earnings.byRegion(profile.workPattern, region),
    [SECTIONS.householdIncome]: (profile, region) => householdIncome.byRegion(region, profile.household),
    [SECTIONS.wealth]: (profile, region) => wealth.byRegion(region),
  };
}

/**
 * The comparisons the app offers, in display order. To add one, add an entry:
 * nothing else needs to change.
 *
 * @param {Data} data
 */
export function createComparisons(data) {
  const { earnings, householdIncome, wealth } = data;
  const inRegion = regionalPopulations(data);
  const yourRegion = (section) => (profile) => inRegion[section](profile, profile.region);

  const pay = (id, population) => new DistributionComparison({ id, section: SECTIONS.pay, measure: grossAnnualPay, population });
  const income = (id, population) =>
    new DistributionComparison({ id, section: SECTIONS.householdIncome, measure: householdTakeHomeIncome, population });
  const ownWealth = (id, population) => new DistributionComparison({ id, section: SECTIONS.wealth, measure: householdWealth, population });

  return [
    pay('pay-everyone', () => earnings.national('all')),
    pay('pay-work-pattern', (profile) => earnings.national(profile.workPattern)),
    pay('pay-age', (profile) => earnings.byAge(profile.workPattern, profile.age)),
    pay('pay-region', yourRegion(SECTIONS.pay)),

    income('household-income-everyone', (profile) => householdIncome.everyone(profile.household)),
    income('household-income-age', (profile) => householdIncome.byAge(profile.age, profile.household)),
    income('household-income-region', yourRegion(SECTIONS.householdIncome)),

    ownWealth('wealth-everyone', () => wealth.households()),
    ownWealth('wealth-age', (profile) => wealth.byAge(profile.age)),
    ownWealth('wealth-region', yourRegion(SECTIONS.wealth)),
  ];
}

/**
 * Each section's measure across every region, for the map, beside the
 * national figure for the same group (e.g. full-time employees). Pay is also
 * broken down by local authority.
 *
 * @param {Data} data
 * @returns {RegionalBreakdown[]}
 */
export function createRegionalBreakdowns(data) {
  const { earnings, householdIncome, wealth } = data;
  const inRegion = regionalPopulations(data);
  return [
    new RegionalBreakdown({
      section: SECTIONS.pay,
      measure: grossAnnualPay,
      regional: inRegion[SECTIONS.pay],
      national: (profile) => earnings.national(profile.workPattern),
      local: (profile) => earnings.localAuthorities(profile.workPattern),
    }),
    new RegionalBreakdown({
      section: SECTIONS.householdIncome,
      measure: householdTakeHomeIncome,
      regional: inRegion[SECTIONS.householdIncome],
      national: (profile) => householdIncome.everyone(profile.household),
    }),
    new RegionalBreakdown({
      section: SECTIONS.wealth,
      measure: householdWealth,
      regional: inRegion[SECTIONS.wealth],
      national: () => wealth.households(),
    }),
  ];
}
