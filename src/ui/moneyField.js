import { parseMoney } from './parseMoney.js';

/**
 * Reads an amount from a form input, flagging text that isn't one.
 * @param {HTMLInputElement} field
 * @returns {number|null} null when blank or unreadable
 */
export function readMoneyField(field) {
  const value = parseMoney(field.value);
  field.toggleAttribute('aria-invalid', value === null && field.value.trim() !== '');
  return value;
}
