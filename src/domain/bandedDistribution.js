/**
 * Turns a banded table (share of the population in each value band, plus the
 * quartiles within each band) into [percentile, value] points for a Distribution.
 *
 * @param {Array<{upper: number|null, quartiles: Array<[number, number|null]>}>} bands
 *   bands in ascending order; `quartiles` are percentiles within the band (0–100)
 * @param {number[]} shares share of the population in each band (any scale; normalised here)
 * @returns {Array<[number, number]>}
 */
export function percentilePointsFromBands(bands, shares) {
  if (bands.length !== shares.length) throw new Error('Each band needs exactly one share');
  const total = shares.reduce((sum, share) => sum + share, 0);

  const points = [];
  let below = 0;
  bands.forEach((band, index) => {
    const share = (shares[index] / total) * 100;
    for (const [withinBand, value] of band.quartiles) {
      if (value !== null) points.push([below + (share * withinBand) / 100, value]);
    }
    below += share;
    if (band.upper !== null && below < 100) points.push([below, band.upper]);
  });
  return points;
}
