const MIN_TAIL_INDEX = 1.1;
const MAX_TAIL_INDEX = 8;
const MAX_PERCENTILE = 99.99;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const interpolate = (x, x0, x1, y0, y1) => (x1 === x0 ? y0 : y0 + ((x - x0) * (y1 - y0)) / (x1 - x0));

/**
 * A population distribution known only at a handful of percentile points,
 * as ONS publishes them (deciles, quartiles, band boundaries...).
 *
 * - Between known points, values are interpolated linearly.
 * - Below the first point, the distribution falls linearly to `floor` at the 0th percentile.
 * - Above the last point, it follows a Pareto (power-law) tail fitted to the last two
 *   points, the standard model for the top of income and wealth distributions.
 *
 * Percentiles are expressed 0–100: the share of the population with a lower value.
 * The distribution remembers which of its points are published figures, so that
 * modelled values can be presented as estimates.
 */
export class Distribution {
  #points;
  #published;
  #tailIndex;

  /**
   * @param {Array<[number, number]>} percentilePoints [percentile, value] pairs
   * @param {{floor?: number, published?: number[]}} [options]
   *   `published`: the percentiles that are published figures (default: every point given)
   */
  constructor(percentilePoints, { floor = 0, published } = {}) {
    const points = Distribution.#monotonic(percentilePoints);
    if (points.length < 2) throw new Error('A distribution needs at least two percentile points');
    if (points[0][0] > 0 && floor < points[0][1]) points.unshift([0, floor]);

    const pointPercentiles = points.map(([percentile]) => percentile).filter((percentile) => percentile > 0);
    this.#points = points;
    this.#published = published ? pointPercentiles.filter((p) => published.some((q) => Math.abs(p - q) < 1e-9)) : pointPercentiles;
    this.#tailIndex = Distribution.#fitParetoIndex(points.at(-2), points.at(-1));
  }

  /** Share (0–100) of the population below `value`. */
  percentileOf(value) {
    const points = this.#points;
    if (value <= points[0][1]) return points[0][0];

    const [lastPercentile, lastValue] = points.at(-1);
    if (value >= lastValue) {
      const above = (100 - lastPercentile) * (lastValue / value) ** this.#tailIndex;
      return Math.min(MAX_PERCENTILE, 100 - above);
    }

    const upper = points.findIndex(([, pointValue]) => pointValue > value);
    const [p0, v0] = points[upper - 1];
    const [p1, v1] = points[upper];
    return interpolate(value, v0, v1, p0, p1);
  }

  /** The value at a given percentile (0–100), e.g. valueAt(50) is the median. */
  valueAt(percentile) {
    const points = this.#points;
    const p = clamp(percentile, points[0][0], MAX_PERCENTILE);

    const [lastPercentile, lastValue] = points.at(-1);
    if (p >= lastPercentile) {
      return lastValue * ((100 - lastPercentile) / (100 - p)) ** (1 / this.#tailIndex);
    }

    const upper = points.findIndex(([pointPercentile]) => pointPercentile > p);
    const [p0, v0] = points[upper - 1];
    const [p1, v1] = points[upper];
    return interpolate(p, p0, p1, v0, v1);
  }

  get median() {
    return this.valueAt(50);
  }

  /** The published [percentile, value] points. */
  get publishedPoints() {
    return this.#points.filter(([percentile]) => this.isKnownAt(percentile)).map(([percentile, value]) => [percentile, value]);
  }

  /** Whether the value at `percentile` is a published point rather than interpolated or modelled. */
  isKnownAt(percentile) {
    return this.#published.some((p) => Math.abs(p - percentile) < 1e-9);
  }

  /** Highest percentile backed by published data; anything above is modelled. */
  get highestPublishedPercentile() {
    return this.#published.at(-1) ?? 0;
  }

  /** The same distribution with every value multiplied by `factor` (e.g. to restate it for another household size). */
  scaledBy(factor) {
    return new Distribution(this.#points.map(([percentile, value]) => [percentile, value * factor]), {
      floor: this.#points[0][1] * factor,
      published: this.#published,
    });
  }

  /**
   * A distribution with this one's shape, rescaled so that it passes through
   * the given anchor points (e.g. a region's published quartiles).
   * Scale factors are interpolated between anchors and held constant beyond them.
   * Only the anchors count as published points of the result.
   * @param {Array<[number, number]>} anchors [percentile, value] pairs
   */
  rescaledThrough(anchors) {
    const ratios = [...anchors]
      .sort((a, b) => a[0] - b[0])
      .map(([percentile, value]) => [percentile, value / this.valueAt(percentile)]);

    const ratioAt = (p) => {
      if (p <= ratios[0][0]) return ratios[0][1];
      if (p >= ratios.at(-1)[0]) return ratios.at(-1)[1];
      const upper = ratios.findIndex(([percentile]) => percentile > p);
      return interpolate(p, ratios[upper - 1][0], ratios[upper][0], ratios[upper - 1][1], ratios[upper][1]);
    };

    const percentiles = new Set([...this.#points.map(([p]) => p), ...anchors.map(([p]) => p)]);
    const points = [...percentiles].map((p) => [p, this.valueAt(p) * ratioAt(p)]);
    return new Distribution(points, { floor: this.#points[0][1], published: anchors.map(([p]) => p) });
  }

  /** Sorts points and drops any that would make the distribution non-increasing. */
  static #monotonic(percentilePoints) {
    const sorted = percentilePoints
      .filter(([p, v]) => Number.isFinite(p) && Number.isFinite(v) && p >= 0 && p < 100)
      .sort((a, b) => a[0] - b[0]);

    const result = [];
    for (const point of sorted) {
      const previous = result.at(-1);
      if (!previous || (point[0] > previous[0] && point[1] > previous[1])) result.push([point[0], point[1]]);
    }
    return result;
  }

  /** Pareto index α such that the share above x falls as x^-α through both points. */
  static #fitParetoIndex([p0, v0], [p1, v1]) {
    if (v0 <= 0) return MIN_TAIL_INDEX;
    const alpha = Math.log((100 - p0) / (100 - p1)) / Math.log(v1 / v0);
    return clamp(alpha, MIN_TAIL_INDEX, MAX_TAIL_INDEX);
  }
}
