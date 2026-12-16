/**
 * @typedef {object} Population Who you are being compared with.
 * @property {string} label          e.g. "full-time employees aged 30 to 39"
 * @property {import('../domain/Distribution.js').Distribution} distribution
 * @property {string} period         e.g. "2026" or "April 2020 to March 2022"
 * @property {Array<object>} sources official releases the figures come from
 * @property {string|null} [note]   how the figures were adapted to you, if they were
 *
 * @typedef {object} ComparisonResult
 * @property {string} id
 * @property {string} section        groups related results: "pay", "household-income", "wealth"
 * @property {string} measure        what was compared, e.g. "Gross annual pay"
 * @property {string|null} explanation how the comparison was adapted to you, if it was
 * @property {number} value          your value
 * @property {number} percentile     share (0–100) of the population below your value
 * @property {Population} population
 */

/**
 * Ranks one of your measures within a population's distribution.
 * Every comparison in the app is one of these, configured differently.
 */
export class DistributionComparison {
  #id;
  #section;
  #measure;
  #selectPopulation;

  /**
   * @param {object} spec
   * @param {string} spec.id
   * @param {string} spec.section
   * @param {{label: string, valueOf: (profile: object) => number|null}} spec.measure
   * @param {(profile: object) => Population|null} spec.population
   */
  constructor({ id, section, measure, population }) {
    this.#id = id;
    this.#section = section;
    this.#measure = measure;
    this.#selectPopulation = population;
  }

  /** @returns {ComparisonResult|null} null when the profile lacks what this comparison needs */
  compare(profile) {
    const value = this.#measure.valueOf(profile);
    if (value === null) return null;

    const population = this.#selectPopulation(profile);
    if (!population) return null;

    return {
      id: this.#id,
      section: this.#section,
      measure: this.#measure.label,
      explanation: population.note ?? null,
      value,
      percentile: population.distribution.percentileOf(value),
      population,
    };
  }
}
