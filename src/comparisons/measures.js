import { totalWealth } from '../domain/profile.js';

/**
 * A Measure is the figure of yours that a comparison ranks:
 *   { id, label, valueOf(profile) -> number|null }
 * It is always the figure as you gave it: any adjustment (such as for
 * household size) is applied to the population instead, so the charts and
 * milestones stay in your own terms.
 */

export const grossAnnualPay = Object.freeze({
  id: 'gross-annual-pay',
  label: 'Gross annual pay',
  valueOf: (profile) => profile.salary,
});

export const householdTakeHomeIncome = Object.freeze({
  id: 'household-take-home-income',
  label: 'Household take-home income',
  valueOf: (profile) => profile.household.income,
});

export const householdWealth = Object.freeze({
  id: 'household-total-wealth',
  label: 'Household total wealth',
  valueOf: (profile) => totalWealth(profile.wealth),
});
