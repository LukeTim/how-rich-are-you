import { REGIONS } from '../config/regions.js';

/**
 * @typedef {object} Figure
 * @property {import('./DistributionComparison.js').Population|null} population null when there are no figures
 * @property {number|null} median        the typical (middle) value
 * @property {number|null} percentile    where your value ranks, when you gave one
 *
 * @typedef {Figure & {area: {code: string, name: string}}} RegionalFigure
 * @typedef {Figure & {area: {code: string, name: string, region: string}}} LocalFigure
 *
 * @typedef {object} RegionalResult
 * @property {string} section
 * @property {string} measure
 * @property {number|null} value          your value
 * @property {Figure} national            the same group across the whole country
 * @property {RegionalFigure[]} regions
 * @property {LocalFigure[]} localAreas   the areas within regions, where there are figures for them
 */

/**
 * One measure compared across every region at once, for the map: the typical
 * value in each region (and, for some measures, each local authority) and
 * where your own value would rank there.
 */
export class RegionalBreakdown {
  #section;
  #measure;
  #regional;
  #national;
  #local;

  /**
   * @param {object} spec
   * @param {string} spec.section
   * @param {{label: string, valueOf: (profile: object) => number|null}} spec.measure
   * @param {(profile: object, regionCode: string) => import('./DistributionComparison.js').Population|null} spec.regional
   * @param {(profile: object) => import('./DistributionComparison.js').Population|null} spec.national
   * @param {(profile: object) => Array<{area: {code: string, name: string, region: string}, population: object|null}>} [spec.local]
   *   the areas within regions, for measures published locally
   */
  constructor({ section, measure, regional, national, local = () => [] }) {
    this.#section = section;
    this.#measure = measure;
    this.#regional = regional;
    this.#national = national;
    this.#local = local;
  }

  get section() {
    return this.#section;
  }

  /** @returns {RegionalResult} */
  compare(profile, regions = REGIONS) {
    const value = this.#measure.valueOf(profile);
    const figure = (population) => ({
      population,
      median: population?.distribution.median ?? null,
      percentile: population && value !== null ? population.distribution.percentileOf(value) : null,
    });
    return {
      section: this.#section,
      measure: this.#measure.label,
      value,
      national: figure(this.#national(profile)),
      regions: regions.map((area) => ({ area, ...figure(this.#regional(profile, area.code)) })),
      localAreas: this.#local(profile).map(({ area, population }) => ({ area, ...figure(population) })),
    };
  }
}
