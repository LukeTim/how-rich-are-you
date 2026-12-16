import { regionName } from '../config/regions.js';
import { describeAgeBand, findAgeBand } from '../domain/ageBands.js';
import { Distribution } from '../domain/Distribution.js';

const WORK_PATTERN_LABELS = Object.freeze({
  all: 'employees',
  'full-time': 'full-time employees',
  'part-time': 'part-time employees',
});

/**
 * @typedef {{code: string, name: string, region: string}} LocalAuthority
 */

/** Pay distributions from the Annual Survey of Hours and Earnings (ASHE). */
export class EarningsData {
  #section;
  #localAuthorities;
  #localPopulations = new Map();

  /** @param {object} section the "earnings" section of the ONS snapshot */
  constructor(section) {
    this.#section = section;
    this.#localAuthorities = new Map((section.localAuthorities ?? []).map((area) => [area.code, Object.freeze({ ...area })]));
  }

  /** @param {'all'|'full-time'|'part-time'} workPattern */
  national(workPattern) {
    const distribution = this.#section.workPatterns[workPattern];
    return distribution ? this.#published(`UK ${WORK_PATTERN_LABELS[workPattern]}`, distribution) : null;
  }

  byAge(workPattern, age) {
    const band = findAgeBand(this.#section.byAge[workPattern] ?? [], age);
    return band ? this.#published(`${WORK_PATTERN_LABELS[workPattern]} ${describeAgeBand(band)}`, band.distribution) : null;
  }

  byRegion(workPattern, regionCode) {
    const distribution = this.#section.byRegion[workPattern]?.[regionCode];
    return distribution ? this.#published(`${WORK_PATTERN_LABELS[workPattern]} living in ${regionName(regionCode)}`, distribution) : null;
  }

  /**
   * Every local authority ONS publishes pay for, with its population for a work pattern (null where there are no figures).
   * @returns {Array<{area: LocalAuthority, population: object|null}>}
   */
  localAuthorities(workPattern) {
    return [...this.#localAuthorities.values()].map((area) => ({ area, population: this.byLocalAuthority(workPattern, area.code) }));
  }

  byLocalAuthority(workPattern, code) {
    const key = `${workPattern} ${code}`;
    if (!this.#localPopulations.has(key)) this.#localPopulations.set(key, this.#localPopulation(workPattern, code));
    return this.#localPopulations.get(key);
  }

  /**
   * ONS publishes fewer percentiles for a local authority than for a region, as
   * its sample is smaller: the curve follows the region's shape, rescaled to pass
   * through every percentile published for the authority itself.
   */
  #localPopulation(workPattern, code) {
    const area = this.#localAuthorities.get(code);
    const published = this.#section.byLocalAuthority?.[workPattern]?.[code];
    const region = area && this.byRegion(workPattern, area.region);
    if (!published?.percentiles.length || !region) return null;
    return this.#population(`${WORK_PATTERN_LABELS[workPattern]} living in ${area.name}`, region.distribution.rescaledThrough(published.percentiles));
  }

  /** A population whose distribution is drawn through the percentiles ONS publishes for it. */
  #published(label, { percentiles }) {
    return this.#population(label, new Distribution(percentiles));
  }

  #population(label, distribution) {
    return {
      label,
      distribution,
      period: String(this.#section.year),
      sources: this.#section.sources,
    };
  }
}
