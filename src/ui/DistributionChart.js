import { h, s } from './dom.js';
import { formatApproxMoney, formatMoney, formatOrdinal, formatShareBelow } from './format.js';

const HEIGHT = 260;
const MARGIN = Object.freeze({ top: 20, right: 16, bottom: 28, left: 52 });
const X_TICKS = [0, 20, 40, 60, 80, 100];
const X_TICKS_NARROW = [0, 25, 50, 75, 100];
const NARROW_PLOT_WIDTH = 400;
const SAMPLE_STEP = 0.5;
const TOOLTIP_WIDTH = 180;
const LABEL_CHAR_WIDTH = 7.5; // approximate, for 13px semibold text

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** A rounded axis maximum and evenly spaced ticks (steps of 1, 2, 2.5 or 5 × 10^n). */
function niceScale(maximum, tickCount = 4) {
  const rough = maximum / tickCount;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((candidate) => candidate >= rough);
  const top = Math.ceil(maximum / step) * step;
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) };
}

const linePath = (points) => points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');

/**
 * "Income parade" chart: everyone lined up from lowest to highest (x, as a
 * percentile) against what they have (y). Marks your position, the median,
 * and shows where the curve is estimated rather than published.
 *
 * spec: { distribution, value|null, populationLabel, valueLabel, xTitle }
 */
export class DistributionChart {
  #plot;
  #tooltip;
  #axisTitle;
  #key;
  #table;
  #spec = null;
  #geometry = null;
  #activePercentile = null;

  /** @param {HTMLElement} container element the chart renders into */
  constructor(container) {
    this.#plot = h('div', { className: 'chart__plot' });
    this.#tooltip = h('div', { className: 'chart__tooltip', 'aria-hidden': 'true', hidden: true });
    // HTML rather than SVG text, so a long title wraps on a narrow screen; padded to centre under the plot area.
    this.#axisTitle = h('p', { className: 'chart__axis-title', 'aria-hidden': 'true', style: `padding: 0 ${MARGIN.right}px 0 ${MARGIN.left}px` });
    this.#key = h('figcaption', { className: 'chart__key' });
    this.#table = h('details', { className: 'chart__table' });
    this.#plot.append(this.#tooltip);
    container.append(this.#plot, this.#axisTitle, this.#key, this.#table);
    new ResizeObserver(() => this.#draw()).observe(this.#plot);
  }

  render(spec) {
    this.#spec = spec;
    this.#axisTitle.textContent = spec.xTitle;
    this.#draw();
    this.#renderKey();
    this.#renderTable();
  }

  /** Says which part of the line is published data and which is estimated. */
  #renderKey() {
    const published = Math.round(this.#spec.distribution.highestPublishedPercentile);
    const swatch = (modifier) =>
      s('svg', { className: 'chart__key-swatch', width: 20, height: 8, 'aria-hidden': 'true' },
        s('line', { className: `chart__line ${modifier}`, x1: 1, x2: 19, y1: 4, y2: 4 }));
    this.#key.replaceChildren(
      h('span', null, swatch(''), 'ONS figures'),
      h('span', null, swatch('chart__line--estimated'), `Estimated, above the ${formatOrdinal(published)} percentile`),
    );
  }

  #draw() {
    const width = this.#plot.clientWidth;
    if (!this.#spec || !width) return;
    const { distribution, value } = this.#spec;

    const innerWidth = width - MARGIN.left - MARGIN.right;
    const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
    const ceiling = Math.max(distribution.valueAt(95), Math.min(value ?? 0, distribution.valueAt(99.5)));
    const yScale = niceScale(ceiling);
    const x = (percentile) => MARGIN.left + (percentile / 100) * innerWidth;
    const y = (amount) => MARGIN.top + innerHeight - (clamp(amount, 0, yScale.top) / yScale.top) * innerHeight;
    this.#geometry = { x, y, innerWidth, innerHeight, width, yTop: yScale.top };

    const lastPercentile = Math.min(99.5, distribution.percentileOf(yScale.top));
    const published = distribution.highestPublishedPercentile;
    const sample = (from, to) => {
      const points = [];
      for (let p = from; p < to; p += SAMPLE_STEP) points.push([x(p), y(distribution.valueAt(p))]);
      points.push([x(to), y(distribution.valueAt(to))]);
      return points;
    };
    const publishedCurve = sample(0, Math.min(published, lastPercentile));
    const estimatedCurve = lastPercentile > published ? sample(published, lastPercentile) : [];
    const baseline = y(0);
    const whole = [...publishedCurve, ...estimatedCurve];
    const area = `${linePath(whole)}L${whole.at(-1)[0].toFixed(1)},${baseline}L${x(0)},${baseline}Z`;

    const svg = s('svg', {
      className: 'chart__svg',
      width,
      height: HEIGHT,
      viewBox: `0 0 ${width} ${HEIGHT}`,
      role: 'img',
      tabindex: 0,
      'aria-label': this.#summary(),
      onpointermove: (event) => this.#pointAt(event),
      onpointerleave: () => this.#setActive(null),
      onkeydown: (event) => this.#onKey(event),
      onfocus: () => this.#setActive(this.#activePercentile ?? this.#defaultPercentile()),
      onblur: () => this.#setActive(null),
    },
      this.#gridAndAxes(yScale),
      s('path', { className: 'chart__area', d: area }),
      s('path', { className: 'chart__line', d: linePath(publishedCurve) }),
      estimatedCurve.length ? s('path', { className: 'chart__line chart__line--estimated', d: linePath(estimatedCurve) }) : null,
      this.#medianLine(distribution),
      value === null ? null : this.#youMarker(value),
      s('g', { className: 'chart__crosshair', visibility: 'hidden' },
        s('line', { y1: MARGIN.top, y2: baseline }),
        s('circle', { r: 4 }),
      ),
    );

    this.#plot.querySelector('svg')?.remove();
    this.#plot.prepend(svg);
    this.#setActive(this.#activePercentile);
  }

  #gridAndAxes(yScale) {
    const { x, y, width, innerWidth } = this.#geometry;
    const xTicks = innerWidth < NARROW_PLOT_WIDTH ? X_TICKS_NARROW : X_TICKS;
    return s('g', { className: 'chart__axes', 'aria-hidden': 'true' },
      yScale.ticks.map((tick) => s('g', null,
        s('line', { className: tick === 0 ? 'chart__baseline' : 'chart__grid', x1: MARGIN.left, x2: width - MARGIN.right, y1: y(tick), y2: y(tick) }),
        s('text', { className: 'chart__tick', x: MARGIN.left - 8, y: y(tick), 'text-anchor': 'end', 'dominant-baseline': 'middle' },
          formatMoney(tick, { compact: true })),
      )),
      xTicks.map((tick) => s('text',{ className: 'chart__tick', x: x(tick), y: y(0) + 18, 'text-anchor': tick === 0 ? 'start' : tick === 100 ? 'end' : 'middle' },
        `${tick}%`)),
    );
  }

  #medianLine(distribution) {
    const { y, width } = this.#geometry;
    const median = distribution.median;
    const label = distribution.isKnownAt(50) ? `Median ${formatMoney(median)}` : `Median about ${formatApproxMoney(median)}`;
    return s('g', { className: 'chart__reference', 'aria-hidden': 'true' },
      s('line', { x1: MARGIN.left, x2: width - MARGIN.right, y1: y(median), y2: y(median) }),
      s('text', { x: MARGIN.left + 6, y: y(median) - 6 }, label),
    );
  }

  #youMarker(value) {
    const { x, y, yTop } = this.#geometry;
    const percentile = this.#spec.distribution.percentileOf(value);
    const px = x(percentile);
    const py = y(value);
    const offScale = value > yTop;
    const label = `You: ${formatMoney(value, { compact: value >= 1_000_000 })}${offScale ? ' (off the scale)' : ''}`;
    // The curve rises left to right, so above-left of the dot is clear; failing room there, below-right is.
    const roomOnLeft = px - 12 - label.length * LABEL_CHAR_WIDTH > MARGIN.left;
    const placement = roomOnLeft
      ? { x: px - 12, y: offScale ? py + 18 : py - 12, 'text-anchor': 'end' }
      : { x: px + 12, y: py + 20, 'text-anchor': 'start' };

    return s('g', { className: 'chart__you', 'aria-hidden': 'true' },
      s('circle', { cx: px, cy: py, r: 6 }),
      s('text', placement, label),
    );
  }

  #pointAt(event) {
    const { innerWidth } = this.#geometry;
    const bounds = event.currentTarget.getBoundingClientRect();
    const percentile = Math.round(((event.clientX - bounds.left - MARGIN.left) / innerWidth) * 100);
    this.#setActive(clamp(percentile, 1, 99));
  }

  #onKey(event) {
    const step = event.shiftKey ? 10 : 1;
    const moves = { ArrowLeft: -step, ArrowRight: step, ArrowDown: -step, ArrowUp: step };
    if (event.key === 'Escape') return this.#setActive(null);
    if (!(event.key in moves)) return;
    event.preventDefault();
    this.#setActive(clamp((this.#activePercentile ?? this.#defaultPercentile()) + moves[event.key], 1, 99));
  }

  #defaultPercentile() {
    const { value, distribution } = this.#spec;
    return value === null ? 50 : clamp(Math.round(distribution.percentileOf(value)), 1, 99);
  }

  /** Moves the crosshair and tooltip to a percentile, or hides them (null). */
  #setActive(percentile) {
    this.#activePercentile = percentile;
    const crosshair = this.#plot.querySelector('.chart__crosshair');
    if (!crosshair || !this.#geometry) return;
    if (percentile === null) {
      crosshair.setAttribute('visibility', 'hidden');
      this.#tooltip.hidden = true;
      return;
    }

    const { x, y, width } = this.#geometry;
    const amount = this.#spec.distribution.valueAt(percentile);
    const [line, dot] = crosshair.children;
    line.setAttribute('x1', x(percentile));
    line.setAttribute('x2', x(percentile));
    dot.setAttribute('cx', x(percentile));
    dot.setAttribute('cy', y(amount));
    crosshair.setAttribute('visibility', 'visible');

    this.#tooltip.replaceChildren(
      h('strong', null, formatMoney(amount)),
      h('span', null, `${formatOrdinal(percentile)} percentile`),
      h('span', null, `More than ${formatShareBelow(percentile)} of ${this.#spec.populationLabel}`),
    );
    const left = x(percentile) + 12 + TOOLTIP_WIDTH > width ? x(percentile) - 12 - TOOLTIP_WIDTH : x(percentile) + 12;
    this.#tooltip.style.left = `${left}px`;
    this.#tooltip.style.top = `${clamp(y(amount) - 20, 0, HEIGHT - 90)}px`;
    this.#tooltip.hidden = false;
  }

  #summary() {
    const { distribution, value, valueLabel, populationLabel } = this.#spec;
    const parts = [
      `Chart of ${valueLabel.toLowerCase()} for ${populationLabel}, from lowest to highest.`,
      `Median ${formatMoney(distribution.median)}; 90th percentile ${formatMoney(distribution.valueAt(90))}.`,
    ];
    if (value !== null) parts.push(`Your ${formatMoney(value)} is more than ${formatShareBelow(distribution.percentileOf(value))} of them.`);
    parts.push('Use the arrow keys to read values along the line.');
    return parts.join(' ');
  }

  #renderTable() {
    const { distribution, valueLabel } = this.#spec;
    const published = distribution.highestPublishedPercentile;
    this.#table.replaceChildren(
      h('summary', null, 'Show the figures behind this chart'),
      h('table', null,
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Percentile'), h('th', { scope: 'col' }, valueLabel))),
        h('tbody', null,
          distribution.publishedPoints.map(([percentile, amount]) =>
            h('tr', null, h('td', null, formatOrdinal(Math.round(percentile))), h('td', null, formatMoney(amount)))),
          [95, 99].filter((p) => p > published).map((percentile) =>
            h('tr', { className: 'is-estimated' },
              h('td', null, `${formatOrdinal(percentile)} (estimated)`),
              h('td', null, formatMoney(distribution.valueAt(percentile))))),
        ),
      ),
    );
  }
}
