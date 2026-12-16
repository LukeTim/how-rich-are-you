import { h } from './dom.js';
import { capitalise, formatRank, formatShareBelow } from './format.js';

/**
 * One row per comparison: who you are compared with, a bar filled to your
 * percentile (with a tick at the median), and your rank.
 * @param {Array<import('../comparisons/DistributionComparison.js').ComparisonResult>} results
 * @param {(result) => string} describe full sentence for screen readers and tooltips
 */
export function renderMeterList(results, describe) {
  return h('ul', { className: 'meters' },
    results.map((result) => {
      const sentence = describe(result);
      return h('li', { className: 'meter', title: sentence },
        h('span', { className: 'meter__label' }, capitalise(result.population.label)),
        h('span', { className: 'meter__track', 'aria-hidden': 'true' },
          h('span', { className: 'meter__fill', style: `width: ${result.percentile.toFixed(1)}%` }),
          h('span', { className: 'meter__median' }),
        ),
        h('span', { className: 'meter__figure', 'aria-hidden': 'true' },
          h('strong', null, formatRank(result.percentile)),
          h('span', null, `beats ${formatShareBelow(result.percentile)}`),
        ),
        h('span', { className: 'visually-hidden' }, sentence),
      );
    }),
  );
}
