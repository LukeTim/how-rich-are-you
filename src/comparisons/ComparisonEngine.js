/**
 * Runs every comparison that applies to a profile.
 * Knows nothing about particular comparisons: they are injected.
 */
export class ComparisonEngine {
  #comparisons;

  /** @param {Array<{compare(profile): object|null}>} comparisons */
  constructor(comparisons) {
    this.#comparisons = [...comparisons];
  }

  /** @returns {Array<import('./DistributionComparison.js').ComparisonResult>} */
  compare(profile) {
    return this.#comparisons.map((comparison) => comparison.compare(profile)).filter(Boolean);
  }
}
