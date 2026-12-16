/**
 * Works out a household's take-home income from its members' pay, counting
 * what ONS counts as disposable income: pay after income tax and National
 * Insurance, plus Child Benefit and other income, minus council tax.
 *
 * Income tax is charged on each person, not the household, so pay is given
 * per earner. Assumes employees under State Pension age with a standard tax
 * code. The rates come in as `rules` (see config/taxRules.js).
 */

/** Tax on `amount` under marginal-rate bands, each running from its `from` to the next one's. */
function taxOnBands(amount, bands) {
  return bands.reduce((total, { from, rate }, index) => {
    const to = bands[index + 1]?.from ?? Infinity;
    return total + Math.max(0, Math.min(amount, to) - from) * rate;
  }, 0);
}

export function personalAllowance(income, { amount, taperFrom, taperRate }) {
  return Math.max(0, amount - Math.max(0, income - taperFrom) * taperRate);
}

/** Income tax on a year's pay, with Scottish rates for people who live in Scotland. */
export function incomeTax(pay, rules, { scottish = false } = {}) {
  const taxable = Math.max(0, pay - personalAllowance(pay, rules.personalAllowance));
  return taxOnBands(taxable, scottish ? rules.incomeTax.scotland : rules.incomeTax.rest);
}

/** An employee's National Insurance on a year's pay. */
export function nationalInsurance(pay, rules) {
  return taxOnBands(pay, rules.nationalInsurance);
}

/**
 * Child Benefit for a household's children, less the High Income Child
 * Benefit Charge that its higher earner pays back.
 * @returns {{amount: number, charge: number}} amount is what the household keeps
 */
export function childBenefit(children, higherEarnerIncome, rules) {
  if (children < 1) return { amount: 0, charge: 0 };
  const { eldest, additional } = rules.childBenefit;
  const entitlement = eldest + additional * (children - 1);

  const { from, to } = rules.highIncomeChildBenefitCharge;
  const step = (to - from) / 100; // 1% for every full step over the threshold
  const share = Math.min(100, Math.max(0, Math.floor((higherEarnerIncome - from) / step))) / 100;
  const charge = entitlement * share;
  return { amount: entitlement - charge, charge };
}

/**
 * @typedef {object} HouseholdPay
 * @property {Array<{label: string, pay: number}>} earners  each working adult's gross annual pay (£)
 * @property {number} [children]     dependent children
 * @property {number} [otherIncome]  anything else coming in, after tax (£ a year)
 * @property {number} [councilTax]   (£ a year)
 * @property {boolean} [scottish]    lives in Scotland
 *
 * @typedef {object} EarnerTakeHome
 * @property {string} label
 * @property {number} pay
 * @property {number} incomeTax
 * @property {number} nationalInsurance
 * @property {number} takeHome
 *
 * @typedef {object} TakeHome
 * @property {number} total  the household's annual take-home income (£)
 * @property {EarnerTakeHome[]} earners
 * @property {{amount: number, charge: number}} childBenefit
 * @property {number} otherIncome
 * @property {number} councilTax
 * @property {string} taxYear
 * @property {boolean} scottish
 */

/**
 * @param {HouseholdPay} household
 * @returns {TakeHome}
 */
export function householdTakeHome({ earners, children = 0, otherIncome = 0, councilTax = 0, scottish = false }, rules) {
  const people = earners.map(({ label, pay }) => {
    const tax = incomeTax(pay, rules, { scottish });
    const insurance = nationalInsurance(pay, rules);
    return { label, pay, incomeTax: tax, nationalInsurance: insurance, takeHome: pay - tax - insurance };
  });
  const benefit = childBenefit(children, Math.max(0, ...earners.map(({ pay }) => pay)), rules);
  const pay = people.reduce((sum, { takeHome }) => sum + takeHome, 0);

  return {
    total: pay + benefit.amount + otherIncome - councilTax,
    earners: people,
    childBenefit: benefit,
    otherIncome,
    councilTax,
    taxYear: rules.taxYear,
    scottish,
  };
}
