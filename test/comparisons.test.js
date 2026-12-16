import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createComparisons, SECTIONS } from '../src/comparisons/catalogue.js';
import { ComparisonEngine } from '../src/comparisons/ComparisonEngine.js';
import { DistributionComparison } from '../src/comparisons/DistributionComparison.js';
import { grossAnnualPay, householdTakeHomeIncome } from '../src/comparisons/measures.js';
import { Distribution } from '../src/domain/Distribution.js';
import { createProfile } from '../src/domain/profile.js';

const distribution = new Distribution([[10, 10_000], [50, 30_000], [90, 70_000]]);
const population = (label) => ({ label, distribution, period: 'test', sources: [] });

describe('DistributionComparison', () => {
  const comparison = new DistributionComparison({
    id: 'pay',
    section: SECTIONS.pay,
    measure: grossAnnualPay,
    population: (profile) => (profile.age === null ? null : population('people your age')),
  });

  it('ranks your value in the population', () => {
    const result = comparison.compare(createProfile({ salary: 30_000, age: 40 }));
    assert.equal(result.id, 'pay');
    assert.equal(result.percentile, 50);
    assert.equal(result.value, 30_000);
    assert.equal(result.explanation, null);
    assert.equal(result.population.label, 'people your age');
  });

  it('does not apply without your value', () => {
    assert.equal(comparison.compare(createProfile({ age: 40 })), null);
  });

  it('does not apply without a population', () => {
    assert.equal(comparison.compare(createProfile({ salary: 30_000 })), null);
  });

  it('ranks your figure as given and passes on how the population was adapted', () => {
    const household = new DistributionComparison({
      id: 'household',
      section: SECTIONS.householdIncome,
      measure: householdTakeHomeIncome,
      population: () => ({ ...population('people in the UK'), note: 'Restated for your household.' }),
    });
    const result = household.compare(createProfile({ household: { income: 40_200, adults: 1 } }));
    assert.equal(result.value, 40_200);
    assert.equal(result.explanation, 'Restated for your household.');
  });
});

describe('ComparisonEngine', () => {
  it('returns only the comparisons that apply', () => {
    const engine = new ComparisonEngine([
      { compare: () => ({ id: 'a' }) },
      { compare: () => null },
      { compare: () => ({ id: 'c' }) },
    ]);
    assert.deepEqual(engine.compare(createProfile()).map(({ id }) => id), ['a', 'c']);
  });
});

describe('createComparisons', () => {
  // Stand-ins for the data objects: the catalogue depends only on their interfaces.
  const data = {
    earnings: {
      national: (pattern) => population(`${pattern} employees`),
      byAge: (pattern, age) => (age ? population(`${pattern} employees your age`) : null),
      byRegion: (pattern, region) => (region ? population(`${pattern} employees in your region`) : null),
    },
    householdIncome: {
      everyone: () => population('people in the UK'),
      byAge: (age) => (age ? population('people your age') : null),
      byRegion: (region) => (region ? population('people in your region') : null),
    },
    wealth: {
      households: () => population('households'),
      byAge: (age) => (age ? population('households of people your age') : null),
      byRegion: (region) => (region ? population('households in your region') : null),
    },
  };
  const engine = new ComparisonEngine(createComparisons(data));

  it('compares pay nationally, by work pattern, age and region', () => {
    const results = engine.compare(createProfile({ salary: 30_000, age: 30, region: 'E12000007', workPattern: 'part-time' }));
    assert.deepEqual(results.map(({ id }) => id), ['pay-everyone', 'pay-work-pattern', 'pay-age', 'pay-region']);
    assert.equal(results[1].population.label, 'part-time employees');
  });

  it('compares household income nationally, by age and by region', () => {
    const results = engine.compare(createProfile({ age: 30, region: 'E12000007', household: { income: 40_000 } }));
    assert.deepEqual(results.map(({ id }) => id), ['household-income-everyone', 'household-income-age', 'household-income-region']);
  });

  it('runs only the sections you gave figures for', () => {
    const results = engine.compare(createProfile({ wealth: { savings: 5_000 } }));
    assert.deepEqual(results.map(({ section }) => section), [SECTIONS.wealth]);
  });

  it('runs everything for a full profile', () => {
    const results = engine.compare(createProfile({
      salary: 30_000, age: 30, region: 'E12000007', household: { income: 40_000 }, wealth: { property: 100_000 },
    }));
    assert.equal(results.length, 10);
  });
});
