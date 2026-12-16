import { DistributionChart } from './DistributionChart.js';
import { h } from './dom.js';
import { formatApproxMoney, formatMoney } from './format.js';
import { renderMeterList } from './MeterList.js';

/** Percentile milestones offered as the "next step up". */
const MILESTONES = Object.freeze([
  [50, 'top half'],
  [75, 'top 25%'],
  [90, 'top 10%'],
  [95, 'top 5%'],
  [99, 'top 1%'],
]);

/**
 * Renders one results section (pay, household income or wealth): a summary,
 * a meter for each comparison, and a chart of the section's main population.
 */
export class SectionView {
  #config;
  #summary;
  #details;
  #meters;
  #chart;
  #milestones;
  #note;

  /**
   * @param {HTMLElement} root the section's container
   * @param {object} config one of SECTION_CONFIGS
   */
  constructor(root, config) {
    this.#config = config;
    this.#summary = h('p', { className: 'section__summary' });
    this.#meters = h('div');
    const chartContainer = h('figure', { className: 'chart' });
    this.#milestones = h('ul', { className: 'milestones' });
    this.#note = h('p', { className: 'section__note' });
    this.#details = h('div', { className: 'section__details' }, this.#meters, chartContainer, this.#milestones, this.#note);

    root.replaceChildren(h('h2', null, config.title), this.#summary, this.#details);
    this.#chart = new DistributionChart(chartContainer);
  }

  /** @param {Array<import('../comparisons/DistributionComparison.js').ComparisonResult>} results this section's results, main population first */
  render(results) {
    const [main] = results;
    this.#details.hidden = !main;
    if (!main) {
      this.#summary.textContent = this.#config.emptyMessage;
      this.#summary.classList.add('is-empty');
      return;
    }

    this.#summary.classList.remove('is-empty');
    this.#summary.replaceChildren(this.#config.describe(main), main.explanation ? h('span', { className: 'section__explanation' }, ` ${main.explanation}`) : '');
    this.#meters.replaceChildren(renderMeterList(results, this.#config.describe));
    this.#chart.render({
      distribution: main.population.distribution,
      value: main.value,
      populationLabel: main.population.label,
      valueLabel: this.#config.valueLabel,
      xTitle: this.#config.xTitle,
    });
    this.#milestones.replaceChildren(...this.#milestoneItems(main));
    this.#note.textContent = this.#config.note(main.population.period);
  }

  #milestoneItems({ population: { distribution }, value, percentile }) {
    // Published points are shown exactly; interpolated ones are rounded so they don't look more precise than they are.
    const amountAt = (p) => distribution.isKnownAt(p)
      ? [h('strong', null, formatMoney(distribution.valueAt(p)))]
      : ['about ', h('strong', null, formatApproxMoney(distribution.valueAt(p)))];

    const items = [
      h('li', null, 'Median ', ...amountAt(50)),
      h('li', null, 'Top 10% from ', ...amountAt(90)),
      h('li', null, 'Top 1% from ', ...amountAt(99), distribution.highestPublishedPercentile < 99 ? ' (estimated)' : ''),
    ];

    const next = MILESTONES.find(([milestone]) => milestone > percentile);
    if (next) {
      const [milestone, rank] = next;
      const shortfall = distribution.valueAt(milestone) - value;
      items.push(h('li', { className: 'milestones__next' }, this.#config.nextStep(formatApproxMoney(shortfall), rank)));
    }
    return items;
  }
}
