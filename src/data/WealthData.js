import { regionName } from '../config/regions.js';
import { describeAgeBand, findAgeBand } from '../domain/ageBands.js';
import { percentilePointsFromBands } from '../domain/bandedDistribution.js';
import { Distribution } from '../domain/Distribution.js';

/**
 * Household wealth distributions from the Wealth and Assets Survey (Great Britain).
 *
 * ONS publishes the share of households in each wealth band and quartiles
 * within each band. Subgroups are given either as band shares (age) or as
 * quartiles (region); the remaining shape is borrowed from all households.
 */
export class WealthData {
  #section;
  #households;

  /** @param {object} section the "wealth" section of the ONS snapshot */
  constructor(section) {
    this.#section = section;
    const { bandShares, quartiles } = section.households;
    this.#households = new Distribution([...percentilePointsFromBands(section.bands, bandShares), ...quartiles]);
  }

  households() {
    return this.#population('households in Great Britain', this.#households);
  }

  /** Wealth is measured per household, so this ranks the households people of your age live in. */
  byAge(age) {
    const band = findAgeBand(this.#section.byAge, age);
    return band ? this.#population(`households of people ${describeAgeBand(band)}`, this.#fromBandShares(band.bandShares)) : null;
  }

  byRegion(regionCode) {
    const region = this.#section.byRegion[regionCode];
    return region
      ? this.#population(`households in ${regionName(regionCode)}`, this.#households.rescaledThrough(region.quartiles))
      : null;
  }

  /** Share (%) of all household wealth held by each tenth of households, poorest first. */
  get decileShares() {
    return this.#section.decileShares;
  }

  #fromBandShares(shares) {
    return new Distribution(percentilePointsFromBands(this.#section.bands, shares));
  }

  #population(label, distribution) {
    return { label, distribution, period: this.#section.period, sources: this.#section.sources };
  }
}
