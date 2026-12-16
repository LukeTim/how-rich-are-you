import { REGIONS, SCOTLAND } from '../config/regions.js';
import { createProfile, totalWealth } from '../domain/profile.js';
import { h } from './dom.js';
import { formatMoney } from './format.js';
import { readMoneyField } from './moneyField.js';

/**
 * Reads the "about you" form into a Profile and announces every change.
 * Field names in the markup are the contract: see index.html.
 */
export class ProfileForm {
  #form;
  #householdIncome;
  #listeners = [];

  /**
   * @param {HTMLFormElement} form
   * @param {{read(household: object): number|null}} householdIncome reads the household's take-home income
   */
  constructor(form, householdIncome) {
    this.#form = form;
    this.#householdIncome = householdIncome;
    this.#populateRegions(form.elements.namedItem('region'));

    form.addEventListener('input', () => this.#changed());
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.#changed();
    });
    form.addEventListener('reset', () => setTimeout(() => this.#changed())); // fields reset after the event
  }

  /** @param {(profile: import('../domain/profile.js').Profile) => void} listener */
  onChange(listener) {
    this.#listeners.push(listener);
  }

  /** @returns {import('../domain/profile.js').Profile} */
  read() {
    const money = (name) => readMoneyField(this.#field(name));
    const whole = (name) => {
      const value = this.#field(name).value.trim();
      return value === '' ? null : Number(value);
    };

    const profile = createProfile({
      salary: money('salary'),
      age: whole('age'),
      workPattern: this.#form.elements.namedItem('workPattern').value,
      region: this.#field('region').value,
      household: {
        adults: whole('adults'),
        childrenUnder14: whole('childrenUnder14'),
        children14OrOver: whole('children14OrOver'),
      },
      wealth: {
        property: money('property'),
        pensions: money('pensions'),
        savings: money('savings'),
        possessions: money('possessions'),
      },
    });

    const income = this.#householdIncome.read({
      salary: profile.salary,
      ...profile.household,
      scottish: profile.region === SCOTLAND,
    });
    return createProfile({ ...profile, household: { ...profile.household, income } });
  }

  #changed() {
    const profile = this.read();
    const total = totalWealth(profile.wealth);
    this.#field('wealthTotal').value = total === null ? '—' : formatMoney(total);
    for (const listener of this.#listeners) listener(profile);
  }

  #field(name) {
    return this.#form.elements.namedItem(name);
  }

  #populateRegions(select) {
    select.append(...REGIONS.map(({ code, name }) => h('option', { value: code }, name)));
  }
}
