import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TAX_RULES } from '../src/config/taxRules.js';
import { childBenefit, householdTakeHome, incomeTax, nationalInsurance, personalAllowance } from '../src/domain/takeHome.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual} ≠ ${expected}`);

describe('incomeTax', () => {
  it('charges nothing up to the Personal Allowance', () => {
    assert.equal(incomeTax(12_570, TAX_RULES), 0);
    assert.equal(incomeTax(-5_000, TAX_RULES), 0);
  });

  it('charges basic and higher rates at the GOV.UK thresholds', () => {
    near(incomeTax(35_000, TAX_RULES), (35_000 - 12_570) * 0.2);
    near(incomeTax(50_270, TAX_RULES), 37_700 * 0.2);
    near(incomeTax(60_000, TAX_RULES), 37_700 * 0.2 + 9_730 * 0.4);
  });

  it('tapers the Personal Allowance away between £100,000 and £125,140', () => {
    assert.equal(personalAllowance(100_000, TAX_RULES.personalAllowance), 12_570);
    assert.equal(personalAllowance(110_000, TAX_RULES.personalAllowance), 7_570);
    assert.equal(personalAllowance(125_140, TAX_RULES.personalAllowance), 0);
    near(incomeTax(110_000, TAX_RULES), 37_700 * 0.2 + (102_430 - 37_700) * 0.4);
    near(incomeTax(130_000, TAX_RULES), 37_700 * 0.2 + (125_140 - 37_700) * 0.4 + 4_860 * 0.45);
  });

  it('uses Scottish bands, which GOV.UK quotes with the allowance added', () => {
    const scottish = (pay) => incomeTax(pay, TAX_RULES, { scottish: true });
    near(scottish(16_537), (16_537 - 12_570) * 0.19);
    near(scottish(29_526) - scottish(16_537), (29_526 - 16_537) * 0.2);
    near(scottish(43_662) - scottish(29_526), (43_662 - 29_526) * 0.21);
    near(scottish(75_000) - scottish(43_662), (75_000 - 43_662) * 0.42);
    near(scottish(140_000) - scottish(130_000), 10_000 * 0.48);
  });
});

describe('nationalInsurance', () => {
  it('charges 8% between the thresholds and 2% above', () => {
    assert.equal(nationalInsurance(12_000, TAX_RULES), 0);
    near(nationalInsurance(35_000, TAX_RULES), (35_000 - 12_570) * 0.08);
    near(nationalInsurance(60_000, TAX_RULES), 37_700 * 0.08 + 9_730 * 0.02);
  });
});

describe('childBenefit', () => {
  it('pays the eldest-child rate once and the lower rate for the rest', () => {
    assert.deepEqual(childBenefit(0, 30_000, TAX_RULES), { amount: 0, charge: 0 });
    near(childBenefit(1, 30_000, TAX_RULES).amount, 27.05 * 52);
    near(childBenefit(3, 30_000, TAX_RULES).amount, (27.05 + 2 * 17.9) * 52);
  });

  it('takes back 1% for every full £200 the higher earner makes over £60,000', () => {
    const full = (27.05 + 17.9) * 52;
    near(childBenefit(2, 60_199, TAX_RULES).amount, full);
    near(childBenefit(2, 70_000, TAX_RULES).charge, full / 2);
    near(childBenefit(2, 70_399, TAX_RULES).charge, full * 0.51);
    assert.equal(childBenefit(2, 95_000, TAX_RULES).amount, 0);
  });
});

describe('householdTakeHome', () => {
  it('adds up each earner’s take-home pay, Child Benefit and other income, less council tax', () => {
    const result = householdTakeHome(
      {
        earners: [{ label: 'You', pay: 40_000 }, { label: 'Your partner', pay: 30_000 }],
        children: 2,
        otherIncome: 1_000,
        councilTax: 2_000,
      },
      TAX_RULES,
    );
    const [you, partner] = result.earners;
    near(you.incomeTax, 5_486);
    near(you.nationalInsurance, 2_194.4);
    near(you.takeHome, 32_319.6);
    near(partner.takeHome, 30_000 - 3_486 - 1_394.4);
    near(result.childBenefit.amount, 2_337.4);
    near(result.total, 32_319.6 + 25_119.6 + 2_337.4 + 1_000 - 2_000);
    assert.equal(result.taxYear, TAX_RULES.taxYear);
  });

  it('charges each person separately, so one earner pays more than two on the same total', () => {
    const one = householdTakeHome({ earners: [{ label: 'You', pay: 90_000 }] }, TAX_RULES);
    const two = householdTakeHome({ earners: [{ label: 'You', pay: 45_000 }, { label: 'Your partner', pay: 45_000 }] }, TAX_RULES);
    assert.ok(two.total - one.total > 8_000);
  });

  it('works for households with no earnings', () => {
    const result = householdTakeHome({ earners: [], children: 1, otherIncome: 12_000 }, TAX_RULES);
    near(result.total, 12_000 + 27.05 * 52);
  });
});
