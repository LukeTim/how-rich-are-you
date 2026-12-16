import { h } from './dom.js';
import { formatMoney } from './format.js';
import { readMoneyField } from './moneyField.js';

/**
 * The household income part of the form. People either give their
 * household's take-home income, or their pay before tax and let the tool
 * work out take-home, showing its working.
 */
export class HouseholdIncomeFields {
  #form;
  #takeHome;

  /**
   * @param {HTMLFormElement} form
   * @param {(household: import('../domain/takeHome.js').HouseholdPay) => import('../domain/takeHome.js').TakeHome} takeHome
   */
  constructor(form, takeHome) {
    this.#form = form;
    this.#takeHome = takeHome;
  }

  /**
   * Reads the household's annual take-home income, and shows the fields and
   * working for the way it was given.
   * @param {{salary: number|null, adults: number, childrenUnder14: number, children14OrOver: number, scottish: boolean}} household
   * @returns {number|null}
   */
  read({ salary, adults, childrenUnder14, children14OrOver, scottish }) {
    const fromPay = this.#form.elements.namedItem('incomeBasis').value !== 'take-home';
    this.#show(fromPay, adults);
    if (!fromPay) return readMoneyField(this.#field('householdIncome'));

    const result = this.#workOut({ salary, adults, children: childrenUnder14 + children14OrOver, scottish });
    this.#showWorking(result);
    return result?.total ?? null;
  }

  #workOut({ salary, adults, children, scottish }) {
    const partner = adults > 1 ? readMoneyField(this.#field('partnerSalary')) : null;
    const otherIncome = readMoneyField(this.#field('otherIncome'));
    const councilTax = readMoneyField(this.#field('councilTax'));
    const earners = [
      { label: 'You', pay: salary },
      { label: 'Your partner', pay: partner },
    ].filter(({ pay }) => pay !== null);

    if (!earners.length && otherIncome === null) return null;
    return this.#takeHome({ earners, children, otherIncome: otherIncome ?? 0, councilTax: councilTax ?? 0, scottish });
  }

  #show(fromPay, adults) {
    for (const group of this.#form.querySelectorAll('[data-income-basis]')) {
      group.hidden = (group.dataset.incomeBasis === 'take-home') === fromPay;
    }
    this.#form.querySelector('[data-partner-field]').hidden = adults < 2;
  }

  /** @param {import('../domain/takeHome.js').TakeHome|null} result */
  #showWorking(result) {
    this.#field('takeHome').value = result ? formatMoney(result.total) : '—';
    this.#form.querySelector('[data-take-home-breakdown]').replaceChildren(...(result ? [workingTable(result)] : []));
  }

  #field(name) {
    return this.#form.elements.namedItem(name);
  }
}

const money = (value) => formatMoney(Math.round(value));
const added = (value) => `+${money(value)}`;
const takenOff = (value) => `−${money(value)}`;

/** @param {import('../domain/takeHome.js').TakeHome} result */
function workingTable({ earners, childBenefit, otherIncome, councilTax, taxYear, scottish }) {
  const row = (label, detail, beforeTax, takeHome) =>
    h('tr', null,
      h('th', { scope: 'row' }, label, detail ? h('span', null, detail) : null),
      h('td', null, beforeTax),
      h('td', null, takeHome),
    );
  const hasChildBenefit = childBenefit.amount > 0 || childBenefit.charge > 0;

  return h('table', { className: 'take-home__table' },
    h('caption', null, `${taxYear} ${scottish ? 'Scottish income tax' : 'income tax'} and National Insurance, for employees with a standard tax code`),
    h('thead', null,
      h('tr', null, h('td'), h('th', { scope: 'col' }, 'Before tax'), h('th', { scope: 'col' }, 'Take-home')),
    ),
    h('tbody', null,
      earners.map((earner) =>
        row(earner.label, `${money(earner.incomeTax)} tax, ${money(earner.nationalInsurance)} NI`, money(earner.pay), money(earner.takeHome)),
      ),
      hasChildBenefit
        ? row('Child Benefit', childBenefit.charge > 0 ? `less ${money(childBenefit.charge)} tax charge` : null, '', added(childBenefit.amount))
        : null,
      otherIncome ? row('Other income', null, '', added(otherIncome)) : null,
      councilTax ? row('Council tax', null, '', takenOff(councilTax)) : null,
    ),
  );
}
