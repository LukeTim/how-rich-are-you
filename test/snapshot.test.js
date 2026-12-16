import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createComparisons } from '../src/comparisons/catalogue.js';
import { ComparisonEngine } from '../src/comparisons/ComparisonEngine.js';
import { createOnsData } from '../src/data/loadOnsData.js';
import { createProfile } from '../src/domain/profile.js';

const snapshot = JSON.parse(readFileSync(new URL('../data/ons-snapshot.json', import.meta.url), 'utf8'));
const data = createOnsData(snapshot);
const couple = { adults: 2, childrenUnder14: 0, children14OrOver: 0 };

describe('local authority pay in the committed snapshot', () => {
  const region = data.earnings.byRegion('full-time', 'E12000007').distribution;
  const camden = data.earnings.byLocalAuthority('full-time', 'E09000007');
  const published = snapshot.earnings.byLocalAuthority['full-time'].E09000007.percentiles;

  it('passes through every percentile ONS publishes for the authority', () => {
    assert.equal(camden.label, 'full-time employees living in Camden');
    for (const [percentile, value] of published) assert.ok(Math.abs(camden.distribution.valueAt(percentile) - value) < 0.01, `P${percentile}`);
    assert.deepEqual(camden.distribution.publishedPoints.map(([p]) => p), published.map(([p]) => p));
  });

  it('follows its region’s shape beyond them', () => {
    const [last] = published.at(-1);
    const ratio = (p) => camden.distribution.valueAt(p) / region.valueAt(p);
    assert.ok(last < 90, 'ONS withholds Camden’s top percentiles');
    assert.ok(Math.abs(ratio(95) - ratio(last)) < 1e-9);
  });

  it('has no figures where ONS withholds them, and works them out once', () => {
    assert.equal(data.earnings.byLocalAuthority('full-time', 'S12000023'), null, 'Orkney');
    assert.equal(data.earnings.byLocalAuthority('full-time', 'E99999999'), null);
    assert.equal(data.earnings.byLocalAuthority('full-time', 'E09000007'), camden);
    const partTime = data.earnings.localAuthorities('part-time');
    assert.equal(partTime.length, 350);
    assert.equal(partTime.filter(({ population }) => population).length, Object.keys(snapshot.earnings.byLocalAuthority['part-time']).length);
  });
});

describe('the committed ONS snapshot', () => {
  it('ranks each section’s published median at the 50th percentile', () => {
    const median = (population) => population.distribution.valueAt(50);
    for (const population of [data.earnings.national('all'), data.householdIncome.everyone(couple), data.wealth.households()]) {
      assert.equal(population.distribution.percentileOf(median(population)), 50);
    }
    assert.equal(data.earnings.national('all').distribution.median, snapshot.earnings.workPatterns.all.median);
    assert.equal(data.wealth.households().distribution.median, snapshot.wealth.households.quartiles[1][1]);
  });

  it('has distributions for every region, age group and work pattern it lists', () => {
    for (const pattern of ['all', 'full-time', 'part-time']) {
      assert.ok(data.earnings.national(pattern));
      assert.ok(data.earnings.byRegion(pattern, 'E12000007'));
      assert.ok(data.earnings.byAge(pattern, 35));
    }
    for (const age of [16, 30, 90]) assert.ok(data.householdIncome.byAge(age, couple));
    for (const code of Object.keys(snapshot.householdIncome.byRegion)) assert.ok(data.householdIncome.byRegion(code, couple));
    assert.equal(Object.keys(snapshot.householdIncome.byRegion).length, 12);
    assert.ok(data.wealth.byAge(40));
    assert.ok(data.wealth.byRegion('S92000003'));
    assert.equal(data.wealth.byRegion('N92000002'), null, 'the Wealth and Assets Survey covers Great Britain only');
  });

  it('produces every comparison for a complete profile', () => {
    const engine = new ComparisonEngine(createComparisons(data));
    const results = engine.compare(createProfile({
      salary: 45_000, age: 35, region: 'E12000007',
      household: { income: 50_000, adults: 2, childrenUnder14: 1 },
      wealth: { property: 150_000, pensions: 60_000, savings: 10_000, possessions: 15_000 },
    }));
    assert.equal(results.length, 10);
    for (const { percentile } of results) assert.ok(percentile > 0 && percentile < 100);
  });

  it('restates household income for your household size without changing your rank', () => {
    const family = { adults: 2, childrenUnder14: 2, children14OrOver: 0 }; // 1.4 times a couple's needs
    const uk = data.householdIncome.everyone(couple).distribution;
    const forFamily = data.householdIncome.everyone(family).distribution;
    assert.equal(forFamily.percentileOf(66_000).toFixed(6), uk.percentileOf(66_000 / 1.4).toFixed(6));
    assert.equal(Math.round(forFamily.median), Math.round(uk.median * 1.4));
  });

  it('places each region across the UK quintile boundaries as DWP reports', () => {
    const uk = data.householdIncome.everyone(couple).distribution;
    const london = data.householdIncome.byRegion('E12000007', couple).distribution;
    const shares = snapshot.householdIncome.byRegion.E12000007.quintileShares;
    const total = shares.reduce((sum, share) => sum + share, 0);
    assert.ok(Math.abs(london.percentileOf(uk.valueAt(80)) - (100 - (shares[4] / total) * 100)) < 1e-6);
    assert.ok(london.median > uk.median, 'London is richer than the UK as a whole');
    assert.ok(data.householdIncome.byRegion('E12000001', couple).distribution.median < uk.median, 'the North East is poorer');
  });

  it('centres each age group on its published median', () => {
    const band = snapshot.householdIncome.byAge.find(({ minAge }) => minAge === 25);
    assert.equal(Math.round(data.householdIncome.byAge(30, couple).distribution.median), band.median);
  });

  it('keeps wealth shares and percentiles in a sensible range', () => {
    const shares = data.wealth.decileShares;
    assert.equal(Math.round(shares.reduce((sum, share) => sum + share, 0)), 100);
    const top1 = data.wealth.households().distribution.valueAt(99);
    assert.ok(top1 > 1_000_000 && top1 < 20_000_000);
  });
});
