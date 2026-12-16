/**
 * @typedef {'full-time'|'part-time'} WorkPattern
 *
 * @typedef {object} Profile What the user tells us about themselves. Unknowns are null.
 * @property {number|null} salary   gross annual pay from employment (£)
 * @property {number|null} age
 * @property {WorkPattern} workPattern
 * @property {string|null} region   ONS (GSS) region code
 * @property {{income: number|null, adults: number, childrenUnder14: number, children14OrOver: number}} household
 *   income is the household's annual disposable (take-home) income (£)
 * @property {{property: number|null, pensions: number|null, savings: number|null, possessions: number|null}} wealth
 */

const orNull = (value) => (Number.isFinite(value) ? value : null);
const count = (value, minimum) => Math.max(minimum, Math.floor(Number.isFinite(value) ? value : minimum));

/** Normalises raw input into a complete, immutable Profile. */
export function createProfile({ salary, age, workPattern, region, household = {}, wealth = {} } = {}) {
  return Object.freeze({
    salary: orNull(salary),
    age: orNull(age),
    workPattern: workPattern === 'part-time' ? 'part-time' : 'full-time',
    region: region || null,
    household: Object.freeze({
      income: orNull(household.income),
      adults: count(household.adults, 1),
      childrenUnder14: count(household.childrenUnder14, 0),
      children14OrOver: count(household.children14OrOver, 0),
    }),
    wealth: Object.freeze({
      property: orNull(wealth.property),
      pensions: orNull(wealth.pensions),
      savings: orNull(wealth.savings),
      possessions: orNull(wealth.possessions),
    }),
  });
}

/** Sum of the wealth components given, or null when none were. */
export function totalWealth(wealth) {
  const known = Object.values(wealth).filter((value) => value !== null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null;
}
