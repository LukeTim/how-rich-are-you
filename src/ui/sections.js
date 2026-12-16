import { SECTIONS } from '../comparisons/catalogue.js';
import { formatShareBelow } from './format.js';

/**
 * Presentation settings for each results section: headings, wording and
 * notes. Keeps copy out of the views, which only lay things out.
 */
export const SECTION_CONFIGS = Object.freeze([
  {
    id: SECTIONS.pay,
    title: 'Your pay',
    emptyMessage: 'Enter your salary to see how your pay compares.',
    valueLabel: 'Gross annual pay',
    xTitle: 'UK employees, lowest paid to highest paid',
    describe: (result) => `You earn more than ${formatShareBelow(result.percentile)} of ${result.population.label}.`,
    nextStep: (amount, rank) => `A pay rise of ${amount} a year would put you in the ${rank} of UK employees.`,
    note: (period) =>
      `Gross pay before tax, from the Annual Survey of Hours and Earnings ${period} (provisional). It covers employees who have been in the same job for more than a year, not the self-employed.`,
  },
  {
    id: SECTIONS.householdIncome,
    title: 'Your household income',
    emptyMessage: 'Enter your pay, or your household’s take-home income, to see how its living standard compares.',
    valueLabel: 'Household take-home income',
    xTitle: 'People in the UK, by household income, poorest to richest',
    describe: (result) => `You are better off than ${formatShareBelow(result.percentile)} of ${result.population.label}.`,
    nextStep: (amount, rank) => `Another ${amount} a year of take-home income would put your household in the ${rank}.`,
    note: (period) =>
      `Disposable income — after income tax, National Insurance and council tax, plus any benefits — from ONS household income statistics for ${period}. ONS adjusts every household’s income for its size; the figures here are restated for a household the size of yours. Comparisons by age follow each age group’s median. Comparisons by region use DWP figures on how many people in each region fall into each fifth of UK incomes.`,
  },
  {
    id: SECTIONS.wealth,
    title: 'Your wealth',
    emptyMessage: 'Enter what your household owns to see how its wealth compares.',
    valueLabel: 'Household total wealth',
    xTitle: 'Households in Great Britain, least wealthy to most wealthy',
    describe: (result) => `Your household is wealthier than ${formatShareBelow(result.percentile)} of ${result.population.label}.`,
    nextStep: (amount, rank) => `Another ${amount} would put your household in the ${rank} of households.`,
    note: (period) =>
      `Total wealth — property, savings and investments, possessions and private pensions, minus debts — from the Wealth and Assets Survey, ${period}. It covers Great Britain only.`,
  },
]);

/**
 * @typedef {object} RegionMapConfig wording for one measure on the region map
 * @property {string} section
 * @property {string} tab
 * @property {string} noun
 * @property {string} nation        the country the figures cover
 * @property {string} explanation   how to use the map
 * @property {string} typical       what the typical figure is
 * @property {string} comparedWith
 * @property {string} prompt        asks for your figure
 * @property {string} noFigures
 * @property {object} [local]       for measures also shown by local authority
 * @property {string} local.open          how to open a region, after the explanation
 * @property {string} local.openHint      the same, beside a region's figures
 * @property {string} local.explanation   how to use the map once a region is open
 * @property {string} local.noFigures
 * @property {string} local.noLocalFigures for a region whose local authorities have no figures
 */

const HOVER = 'Hover over a region, or tap it, to see how you compare with the typical person who lives there.';

/** Wording for each measure on the region map, in tab order. @type {ReadonlyArray<RegionMapConfig>} */
export const REGION_MAP_CONFIGS = Object.freeze([
  {
    section: SECTIONS.pay,
    tab: 'Pay',
    noun: 'pay',
    nation: 'the UK',
    explanation: 'Hover over a region, or tab to it, to see how you compare with the typical employee who lives there.',
    typical: 'Typical pay, for employees who work the hours you do',
    comparedWith: 'the typical employee',
    prompt: 'Enter your salary to see how you compare.',
    noFigures: 'No pay figures for this region.',
    local: {
      open: 'Click or tap it, or press Enter, to see its local authorities.',
      openHint: 'Click the region, or press Enter, to see its local authorities.',
      explanation: 'Hover over a local authority, or tap it, to see how you compare with the typical employee who lives there.',
      noFigures: 'No pay figures for this local authority: ONS withholds them where too few people were surveyed.',
      noLocalFigures: 'ONS publishes no pay figures for this region’s local authorities.',
    },
  },
  {
    section: SECTIONS.householdIncome,
    tab: 'Household income',
    noun: 'household income',
    nation: 'the UK',
    explanation: HOVER,
    typical: 'Typical take-home income, for a household the size of yours',
    comparedWith: 'the typical household',
    prompt: 'Enter your pay or your household’s take-home income to see how you compare.',
    noFigures: 'No household income figures for this region.',
  },
  {
    section: SECTIONS.wealth,
    tab: 'Wealth',
    noun: 'household wealth',
    nation: 'Great Britain',
    explanation: HOVER,
    typical: 'Typical household wealth',
    comparedWith: 'the typical household',
    prompt: 'Enter what your household owns to see how you compare.',
    noFigures: 'No wealth figures: the Wealth and Assets Survey covers Great Britain only.',
  },
]);
