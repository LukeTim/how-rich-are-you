import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Distribution } from '../src/domain/Distribution.js';

const deciles = [[10, 10_000], [20, 15_000], [50, 30_000], [80, 50_000], [90, 70_000]];
const close = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);

describe('Distribution', () => {
  const distribution = new Distribution(deciles);

  it('returns published points exactly', () => {
    for (const [percentile, value] of deciles) {
      close(distribution.percentileOf(value), percentile);
      close(distribution.valueAt(percentile), value);
    }
    assert.equal(distribution.median, 30_000);
  });

  it('interpolates linearly between points', () => {
    close(distribution.percentileOf(40_000), 65);
    close(distribution.valueAt(35), 22_500);
  });

  it('falls to the floor at the 0th percentile', () => {
    close(distribution.percentileOf(5_000), 5);
    assert.equal(distribution.percentileOf(-100), 0);
  });

  it('fits a Pareto tail through the last two points', () => {
    // 20% are above 50k and 10% above 70k, so α = ln 2 / ln 1.4
    const alpha = Math.log(2) / Math.log(70_000 / 50_000);
    close(distribution.valueAt(99), 70_000 * 10 ** (1 / alpha), 1e-6);
    close(distribution.percentileOf(140_000), 100 - 10 * 0.5 ** alpha);
  });

  it('round-trips value and percentile across the whole range', () => {
    for (let p = 1; p < 99.9; p += 0.7) close(distribution.percentileOf(distribution.valueAt(p)), p, 1e-6);
  });

  it('never reaches the 100th percentile', () => {
    assert.ok(distribution.percentileOf(1e12) < 100);
  });

  it('ignores points that would make it non-increasing', () => {
    const messy = new Distribution([[50, 30_000], [10, 10_000], [40, 35_000], [90, 70_000]]);
    assert.deepEqual(messy.publishedPoints, [[10, 10_000], [40, 35_000], [90, 70_000]]);
  });

  it('needs at least two points', () => {
    assert.throws(() => new Distribution([[50, 30_000]]), /at least two/);
  });

  it('knows which percentiles are published', () => {
    assert.equal(distribution.isKnownAt(50), true);
    assert.equal(distribution.isKnownAt(60), false);
    assert.equal(distribution.highestPublishedPercentile, 90);
  });

  it('can be rescaled to pass through new anchor points', () => {
    const regional = distribution.rescaledThrough([[20, 12_000], [50, 33_000], [80, 60_000]]);
    close(regional.valueAt(20), 12_000);
    close(regional.valueAt(50), 33_000);
    close(regional.valueAt(80), 60_000);
    close(regional.valueAt(90), 70_000 * (60_000 / 50_000)); // ratio held beyond the last anchor
  });

  it('counts only the anchors of a rescaled distribution as published', () => {
    const regional = distribution.rescaledThrough([[23.5, 15_000], [50, 33_000]]);
    assert.equal(regional.isKnownAt(50), true);
    assert.equal(regional.isKnownAt(90), false);
    assert.equal(regional.highestPublishedPercentile, 50);
    assert.deepEqual(regional.publishedPoints.map(([p]) => p), [23.5, 50]);
  });

  it('can be scaled, keeping its percentiles and tail', () => {
    const scaled = distribution.scaledBy(1.4);
    for (const p of [5, 10, 35, 50, 90, 99]) close(scaled.valueAt(p), distribution.valueAt(p) * 1.4, 1e-6);
    close(scaled.percentileOf(42_000), distribution.percentileOf(30_000));
    assert.equal(scaled.highestPublishedPercentile, 90);
  });
});
