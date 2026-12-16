import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { describeAgeBand, findAgeBand } from '../src/domain/ageBands.js';
import { percentilePointsFromBands } from '../src/domain/bandedDistribution.js';
import { describeHousehold, equivalenceFactor } from '../src/domain/household.js';
import { createProfile, totalWealth } from '../src/domain/profile.js';

describe('household equivalisation (modified OECD, couple = 1)', () => {
  it('scores households relative to a childless couple', () => {
    assert.equal(equivalenceFactor({ adults: 1 }), 0.67);
    assert.equal(equivalenceFactor({ adults: 2 }), 1);
    assert.equal(equivalenceFactor({ adults: 2, childrenUnder14: 2, children14OrOver: 1 }).toFixed(2), '1.73');
  });

  it('describes a household in words', () => {
    assert.equal(describeHousehold({ adults: 1 }), '1 adult');
    assert.equal(describeHousehold({ adults: 2, childrenUnder14: 2 }), '2 adults and 2 children under 14');
    assert.equal(
      describeHousehold({ adults: 2, childrenUnder14: 1, children14OrOver: 1 }),
      '2 adults, 1 child under 14 and 1 child aged 14 or over',
    );
  });

  it('rejects a household without adults', () => {
    assert.throws(() => equivalenceFactor({ adults: 0 }));
  });
});

describe('percentilePointsFromBands', () => {
  it('places band boundaries and within-band quartiles', () => {
    const bands = [
      { upper: 100, quartiles: [[50, 50]] },
      { upper: null, quartiles: [[25, 150], [75, 300]] },
    ];
    assert.deepEqual(percentilePointsFromBands(bands, [40, 60]), [
      [20, 50],
      [40, 100],
      [55, 150],
      [85, 300],
    ]);
  });

  it('normalises shares that do not sum to 100', () => {
    const points = percentilePointsFromBands([{ upper: 10, quartiles: [] }, { upper: null, quartiles: [] }], [1, 3]);
    assert.deepEqual(points, [[25, 10]]);
  });
});

describe('age bands', () => {
  const bands = [
    { label: '18-21', minAge: 18, maxAge: 21 },
    { label: '22-29', minAge: 22, maxAge: 29 },
    { label: '60+', minAge: 60, maxAge: null },
  ];

  it('finds the band containing an age', () => {
    assert.equal(findAgeBand(bands, 21).label, '18-21');
    assert.equal(findAgeBand(bands, 87).label, '60+');
    assert.equal(findAgeBand(bands, 45), null);
    assert.equal(findAgeBand(bands, null), null);
  });

  it('describes bands in words', () => {
    assert.equal(describeAgeBand(bands[1]), 'aged 22 to 29');
    assert.equal(describeAgeBand(bands[2]), 'aged 60 and over');
    assert.equal(describeAgeBand({ minAge: 0, maxAge: 15 }), 'aged under 16');
  });
});

describe('profile', () => {
  it('fills defaults and freezes', () => {
    const profile = createProfile({ salary: 30_000, workPattern: 'nonsense' });
    assert.equal(profile.workPattern, 'full-time');
    assert.equal(profile.age, null);
    assert.equal(profile.household.adults, 1);
    assert.ok(Object.isFrozen(profile.household));
  });

  it('totals only the wealth components given', () => {
    assert.equal(totalWealth(createProfile().wealth), null);
    assert.equal(totalWealth(createProfile({ wealth: { property: 100_000, savings: -5_000 } }).wealth), 95_000);
  });
});
