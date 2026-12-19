import { h } from './dom.js';

/** Every source the app uses is published under the Open Government Licence v3.0. */
export const OPEN_GOVERNMENT_LICENCE_URL = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/';

/** ONS's own credit line, from its geography licence page. */
export const ONS_CREDIT = 'Source: Office for National Statistics licensed under the Open Government Licence v.3.0.';

/** The licence's wording for a publisher that does not give its own (DWP and GOV.UK don't). */
export const DEFAULT_CREDIT = 'Contains public sector information licensed under the Open Government Licence v3.0.';

const LICENCE_NAME = /Open Government Licence v\.?3\.0/;

/**
 * A credit line with the licence's name linked to the licence, which the
 * licence asks for where possible.
 * @param {string} text
 * @returns {Array<string|Node>} children for h()
 */
export function creditWithLicenceLink(text) {
  const match = LICENCE_NAME.exec(text);
  if (!match) return [text];
  return [
    text.slice(0, match.index),
    h('a', { href: OPEN_GOVERNMENT_LICENCE_URL, target: '_blank', rel: 'noopener' }, match[0]),
    text.slice(match.index + match[0].length),
  ];
}
