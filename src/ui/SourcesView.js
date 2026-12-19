import { h } from './dom.js';
import { formatDate } from './format.js';
import { creditWithLicenceLink, DEFAULT_CREDIT, ONS_CREDIT } from './licence.js';

/**
 * Lists the official releases behind every figure, with links, and how they are used;
 * says the tool is independent; and gives each publisher's credit as the licence asks.
 */
export class SourcesView {
  #root;

  constructor(root) {
    this.#root = root;
  }

  /**
   * @param {{sources: Array<object>, generatedAt: string}} data
   * @param {{taxYear: string, sources: Array<{title: string, url: string}>}} taxRules
   */
  render({ sources, generatedAt }, taxRules) {
    this.#root.replaceChildren(
      h('h2', null, 'Sources and method'),
      h('ul', { className: 'sources' },
        sources.map((source) =>
          h('li', null,
            h('a', { href: source.pageUrl, target: '_blank', rel: 'noopener' }, source.title),
            source.edition ? ` — ${source.edition}` : '',
            source.releaseDate ? `, released ${formatDate(source.releaseDate)}` : '',
            h('span', { className: 'sources__table' }, source.table),
          ),
        ),
      ),
      h('p', null,
        'ONS publishes these figures as percentile points (deciles, quartiles and band boundaries). ',
        'Between published points the tool interpolates in a straight line; above the highest one it fits a Pareto curve, ',
        'the standard model for top incomes and wealth, so “top 1%” figures are estimates. ',
        'Wealth by age uses the share of people in each wealth band, and wealth by region rescales the national curve to that region’s quartiles.',
      ),
      h('p', null,
        'ONS publishes household income adjusted for household size, as what a couple without children would need for the same living standard; ',
        'the tool restates it for a household the size of yours, so you can enter your actual income. ',
        'Household income by age scales the UK curve to each age group’s median. ',
        'ONS does not publish household income by region, so the tool uses the Department for Work and Pensions’ Households Below Average Income figures ',
        'on how many people in each region fall into each fifth of UK incomes, and reshapes the ONS curve to match.',
      ),
      h('p', null,
        `If you give pay before tax, the tool works out take-home income with ${taxRules.taxYear} income tax (Scottish rates in Scotland) `,
        'and employee National Insurance, adds Child Benefit less any High Income Child Benefit Charge, adds other income and takes off council tax. ',
        'It assumes employees under State Pension age with a standard tax code and no salary sacrifice. ',
        'Student loan repayments are not taken off, as they are not a tax. Rates from GOV.UK: ',
        taxRules.sources.flatMap(({ title, url }, index) => [
          index ? ', ' : '',
          h('a', { href: url, target: '_blank', rel: 'noopener' }, title),
        ]),
        '.',
      ),
      h('p', null,
        'This is an independent tool. It is not made by, associated with or endorsed by the Office for National Statistics, ',
        'the Department for Work and Pensions or any other part of government. The rankings, the curves between published figures ',
        'and everything marked as an estimate are worked out by this tool; they are not ONS statistics.',
      ),
      h('ul', { className: 'sources__credits' },
        h('li', null, 'Office for National Statistics figures. ', ...creditWithLicenceLink(ONS_CREDIT)),
        h('li', null, 'Department for Work and Pensions figures and GOV.UK tax rates. ', ...creditWithLicenceLink(DEFAULT_CREDIT)),
      ),
      h('p', null,
        `Data downloaded on ${formatDate(generatedAt)}. Run `, h('code', null, 'npm run update-data'), ' to fetch the latest releases. ',
        'Everything you enter stays in your browser.',
      ),
    );
  }
}
