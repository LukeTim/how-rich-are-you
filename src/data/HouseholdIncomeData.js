import { regionName } from '../config/regions.js';
import { describeAgeBand, findAgeBand } from '../domain/ageBands.js';
import { percentilePointsFromBands } from '../domain/bandedDistribution.js';
import { Distribution } from '../domain/Distribution.js';
import { describeHousehold, equivalenceFactor } from '../domain/household.js';

/** The UK quintile boundaries that DWP's regional table is measured against. */
const QUINTILE_BOUNDARIES = Object.freeze([20, 40, 60, 80]);

/**
 * Household disposable income of individuals, from the ONS "Effects of taxes
 * and benefits" statistics.
 *
 * ONS adjusts ("equivalises") every household's income to what a couple
 * without children would need for the same living standard. Each population
 * here is restated for the household you describe, so it can be compared
 * directly with your household's actual income.
 *
 * - By age, ONS publishes each age group's median; the rest of the curve keeps the UK-wide shape.
 * - By region, DWP publishes the share of each region's people in each fifth of UK incomes;
 *   the UK curve is rescaled so that each region crosses the UK's quintile boundaries at those shares.
 */
export class HouseholdIncomeData {
  #section;
  #everyone;
  #quintileBands;

  /** @param {object} section the "householdIncome" section of the data snapshot */
  constructor(section) {
    this.#section = section;
    this.#everyone = new Distribution(section.distribution.percentiles);
    this.#quintileBands = [...QUINTILE_BOUNDARIES.map((p) => ({ upper: this.#everyone.valueAt(p), quartiles: [] })), { upper: null, quartiles: [] }];
  }

  /** @param {{adults: number, childrenUnder14: number, children14OrOver: number}} household */
  everyone(household) {
    return this.#population('people in the UK', this.#everyone, household);
  }

  byAge(age, household) {
    const band = findAgeBand(this.#section.byAge, age);
    if (!band) return null;
    return this.#population(`people ${describeAgeBand(band)}`, this.#everyone.rescaledThrough([[50, band.median]]), household);
  }

  byRegion(regionCode, household) {
    const shares = this.#section.byRegion[regionCode]?.quintileShares;
    if (!shares) return null;
    const anchors = percentilePointsFromBands(this.#quintileBands, shares);
    return this.#population(`people in ${regionName(regionCode)}`, this.#everyone.rescaledThrough(anchors), household);
  }

  /** @returns {{giniCoefficient: number|null, top1PercentIncomeShare: number|null, p90p10Ratio: number|null}} */
  get facts() {
    return this.#section.facts;
  }

  get period() {
    return this.#section.period;
  }

  #population(label, equivalised, household) {
    const factor = equivalenceFactor(household);
    return {
      label,
      distribution: equivalised.scaledBy(factor),
      period: this.#section.period,
      sources: this.#section.sources,
      note: factor === 1
        ? null
        : `Figures are restated for a household like yours (${describeHousehold(household)}), which needs ${Number(factor.toFixed(2))} times the income of a couple without children for the same standard of living.`,
    };
  }
}
