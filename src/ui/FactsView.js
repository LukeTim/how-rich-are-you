import { h } from './dom.js';
import { formatApproxMoney, formatMoney, formatPercent } from './format.js';

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** "How unequal is Britain?" — context facts drawn straight from the ONS figures. */
export class FactsView {
  #root;

  constructor(root) {
    this.#root = root;
  }

  /** @param {{earnings: object, householdIncome: object, wealth: object}} data */
  render({ earnings, householdIncome, wealth }) {
    const fullTime = earnings.national('full-time');
    const employees = earnings.national('all');
    const households = wealth.households();
    const { top1PercentIncomeShare, giniCoefficient } = householdIncome.facts;
    const deciles = wealth.decileShares;

    const facts = [
      fullTime && `Half of full-time employees earn less than ${formatMoney(fullTime.distribution.median)} a year before tax (${fullTime.period}).`,
      employees && `It takes ${formatMoney(employees.distribution.valueAt(90))} to be among the top 10% of all employees, and an estimated ${formatApproxMoney(employees.distribution.valueAt(99))} to reach the top 1%.`,
      top1PercentIncomeShare !== null && `The richest 1% of people receive ${formatPercent(top1PercentIncomeShare)} of all household disposable income (${householdIncome.period}).`,
      giniCoefficient !== null && `The UK’s Gini coefficient for disposable income is ${formatPercent(giniCoefficient)} — where 0% would mean everyone had the same income.`,
      deciles?.length === 10 && `The wealthiest 10% of households own ${formatPercent(deciles[9])} of all household wealth; the least wealthy half own ${formatPercent(sum(deciles.slice(0, 5)))} between them.`,
      `A typical (median) household in Great Britain has total wealth of ${formatMoney(households.distribution.median)}; joining the wealthiest 1% takes an estimated ${formatApproxMoney(households.distribution.valueAt(99))}.`,
    ].filter(Boolean);

    this.#root.replaceChildren(
      h('h2', null, 'How unequal is Britain?'),
      h('ul', { className: 'facts' }, facts.map((fact) => h('li', null, fact))),
    );
  }
}
