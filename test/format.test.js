import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatApproxMoney, formatMoney, formatOrdinal, formatRank, formatShareBelow } from '../src/ui/format.js';
import { parseMoney } from '../src/ui/parseMoney.js';

describe('parseMoney', () => {
  it('reads amounts the way people type them', () => {
    assert.equal(parseMoney('45000'), 45_000);
    assert.equal(parseMoney('£45,000'), 45_000);
    assert.equal(parseMoney(' 45k '), 45_000);
    assert.equal(parseMoney('1.2m'), 1_200_000);
    assert.equal(parseMoney('-3,000'), -3_000);
  });

  it('returns null for blanks and nonsense', () => {
    assert.equal(parseMoney(''), null);
    assert.equal(parseMoney('lots'), null);
    assert.equal(parseMoney('12x'), null);
  });
});

describe('formatRank', () => {
  it('rounds outwards so the claim is always true', () => {
    assert.equal(formatRank(67.8), 'Top 33%');
    assert.equal(formatRank(98.6), 'Top 2%');
    assert.equal(formatRank(99.62), 'Top 0.4%');
    assert.equal(formatRank(99.999), 'Top 0.1%');
    assert.equal(formatRank(50), 'Top 50%');
    assert.equal(formatRank(15.3), 'Bottom 16%');
    assert.equal(formatRank(0.2), 'Bottom 0.2%');
  });
});

describe('formatShareBelow', () => {
  it('never overstates the share you beat', () => {
    assert.equal(formatShareBelow(67.8), '67%');
    assert.equal(formatShareBelow(0.5), 'less than 1%');
    assert.equal(formatShareBelow(99.67), '99.6%');
  });
});

describe('money formatting', () => {
  it('formats whole pounds and compact amounts', () => {
    assert.equal(formatMoney(34_229.1), '£34,229');
    assert.equal(formatMoney(25_000, { compact: true }), '£25k');
    assert.equal(formatMoney(1_500_000, { compact: true }), '£1.5m');
    assert.equal(formatMoney(2_000_000, { compact: true }), '£2m');
  });

  it('rounds estimates to three significant figures', () => {
    assert.equal(formatApproxMoney(191_378), '£191,000');
    assert.equal(formatApproxMoney(3_341_607), '£3,340,000');
  });

  it('writes ordinals', () => {
    assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 90].map(formatOrdinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '90th']);
  });
});
