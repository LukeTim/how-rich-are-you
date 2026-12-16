import { h } from './dom.js';
import { formatRank } from './format.js';

/**
 * The one big number — where you rank in the first comparison you have data
 * for — plus your headline rank in each of the other sections.
 */
export class HeadlineView {
  #root;
  #configs;

  /**
   * @param {HTMLElement} root
   * @param {Array<object>} sectionConfigs SECTION_CONFIGS, in display order
   */
  constructor(root, sectionConfigs) {
    this.#root = root;
    this.#configs = sectionConfigs;
  }

  render(results) {
    const leads = this.#configs.flatMap((config) => {
      const result = results.find(({ section }) => section === config.id);
      return result ? [{ config, result }] : [];
    });

    if (!leads.length) {
      this.#root.replaceChildren(
        h('p', { className: 'hero__eyebrow' }, 'Your results'),
        h('p', { className: 'hero__prompt' }, 'Fill in as much or as little as you like — your results update as you type.'),
      );
      return;
    }

    const [{ config, result }, ...others] = leads;
    this.#root.replaceChildren(
      h('p', { className: 'hero__eyebrow' }, config.title),
      h('p', { className: 'hero__figure' }, formatRank(result.percentile)),
      h('p', { className: 'hero__sentence' }, config.describe(result)),
      // replaceChildren would print a null as "null", so the list is left out rather than nulled
      ...(others.length
        ? [h('ul', { className: 'hero__others' },
          others.map((other) => h('li', null, other.config.title, h('strong', null, formatRank(other.result.percentile)))))]
        : []),
    );
  }
}
