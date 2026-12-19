import { h, s } from './dom.js';
import { capitalise, formatMoney, formatOrdinal, formatPercent, formatRank } from './format.js';
import { creditWithLicenceLink } from './licence.js';
import { MapLayer } from './MapLayer.js';

/** Five classes, below typical (0) to above typical (4); 2 is "about typical". */
const CLASS_COUNT = 5;
const RANK_LEGEND = ['Bottom 20%', '20–40%', 'Middle 20%', '60–80%', 'Top 20%'];
const MEDIAN_LEGEND = ['10% or more below', '3–10% below', 'Within 3%', '3–10% above', '10% or more above'];

/** Which class an area falls in: by your rank there when you gave a value, else by how its typical value compares with the UK's. */
export function regionClass({ percentile, median }, nationalMedian) {
  if (percentile !== null) return Math.min(CLASS_COUNT - 1, Math.floor(percentile / (100 / CLASS_COUNT)));
  if (median === null || !nationalMedian) return null;
  const difference = median / nationalMedian - 1;
  const thresholds = [-0.1, -0.03, 0.03, 0.1];
  const index = thresholds.findIndex((threshold, i) => (i < 2 ? difference < threshold : difference <= threshold));
  return index === -1 ? CLASS_COUNT - 1 : index;
}

const signed = (amount) => `${formatMoney(Math.abs(Math.round(amount)))} ${amount >= 0 ? 'more' : 'less'}`;
const percentDifference = (ratio) => `${ratio >= 0 ? '+' : '−'}${formatPercent(Math.abs(ratio) * 100, 0)}`;
const rankInSentence = (percentile) => formatRank(percentile).toLowerCase();
const possessive = (place) => `${place}’s`; // "the UK’s", "Great Britain’s"
const byName = (a, b) => a.area.name.localeCompare(b.area.name, 'en-GB');

/**
 * A map of the UK's regions. Choose a measure; hover over, tap or tab to a
 * region to compare yourself with its typical (median) resident, or leave it
 * to compare with the country as a whole. Where a measure is published for
 * local authorities (pay), selecting a region opens it to show them.
 * Colours diverge around "typical": blue where you are better off, red where worse.
 */
export class RegionMap {
  #root;
  #configs;
  #tabs;
  #explanation;
  #toolbar;
  #regionTitle;
  #svg;
  #nation;
  #localFrames = new Map();
  #localLayers = new Map();
  #detail;
  #legend;
  #table;
  #insetNote;
  #chosenSection = null;
  #results = [];
  #ownRegion = null;
  #active = null; // the area being looked at
  #opened = null; // the region shown with its local authorities

  /**
   * @param {HTMLElement} root
   * @param {object} deps
   * @param {{width: number, height: number, insets: Array<object>, regions: Array<{code: string, path: string}>, source: object}} deps.shapes
   * @param {Array<import('./sections.js').RegionMapConfig>} deps.configs
   */
  constructor(root, { shapes, configs }) {
    this.#root = root;
    this.#configs = configs;
    this.#nation = new MapLayer({ ...shapes, areas: shapes.regions });
    this.#build(shapes.source);
  }

  /**
   * @param {Array<import('../comparisons/RegionalBreakdown.js').RegionalResult>} results one per section
   * @param {string|null} ownRegion the region you live in
   */
  render(results, ownRegion) {
    this.#results = results;
    this.#ownRegion = ownRegion;
    this.#root.hidden = false;
    this.#draw();
  }

  /**
   * Lets regions open to show their local authorities.
   * @param {{regions: Array<{code: string, width: number, height: number, insets: Array<object>, areas: Array<{code: string, path: string}>}>}} shapes
   *   as written by scripts/update-map.js
   */
  addLocalAreas({ regions }) {
    for (const frame of regions) this.#localFrames.set(frame.code, frame);
    this.#draw();
  }

  get #section() {
    return this.#chosenSection ?? this.#results.find((result) => result.value !== null)?.section ?? this.#configs[1].section;
  }

  get #result() {
    return this.#results.find((result) => result.section === this.#section);
  }

  get #config() {
    return this.#configs.find((config) => config.section === this.#section);
  }

  /** Whether a region can open: its local authorities are drawn and have figures for this measure. */
  #canOpen(code) {
    return this.#localFrames.has(code) && Boolean(this.#result?.localAreas.some(({ area, population }) => area.region === code && population));
  }

  /** What the map shows now: every region, or the local authorities of the region opened. */
  get #level() {
    const result = this.#result;
    if (!this.#opened) {
      return { layer: this.#nation, figures: result.regions, whole: result.national, wholeName: `${capitalise(this.#config.nation)} as a whole`, local: false };
    }
    const region = result.regions.find(({ area }) => area.code === this.#opened);
    return {
      layer: this.#localLayer(this.#opened),
      figures: result.localAreas.filter(({ area }) => area.region === this.#opened).sort(byName),
      whole: region,
      wholeName: `${region.area.name} as a whole`,
      local: true,
    };
  }

  #localLayer(code) {
    if (!this.#localLayers.has(code)) {
      const layer = new MapLayer(this.#localFrames.get(code), 'region-map__layer--local');
      this.#svg.append(layer.element);
      this.#localLayers.set(code, layer);
    }
    return this.#localLayers.get(code);
  }

  #build(source) {
    this.#tabs = h('div', { className: 'segmented region-map__tabs', role: 'radiogroup', 'aria-label': 'Compare' },
      this.#configs.map(({ section, tab }) =>
        h('label', null,
          h('input', { type: 'radio', name: 'region-map-measure', value: section, onchange: () => this.#choose(section) }),
          h('span', null, tab),
        ),
      ),
    );

    this.#svg = s('svg', { className: 'region-map__svg', role: 'group' },
      s('defs', null,
        s('pattern', { id: 'region-map-no-data', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
          s('line', { x1: 0, y1: 0, x2: 0, y2: 8, className: 'region-map__hatch' }),
        ),
      ),
      this.#nation.element,
    );
    const code = (event) => event.target.dataset?.code;
    this.#svg.addEventListener('pointerover', (event) => this.#activate(code(event)));
    this.#svg.addEventListener('pointerdown', (event) => this.#activate(code(event)));
    this.#svg.addEventListener('pointerleave', (event) => event.pointerType === 'mouse' && this.#activate(null));
    this.#svg.addEventListener('focusin', (event) => this.#activate(code(event)));
    this.#svg.addEventListener('focusout', () => this.#activate(null));
    this.#svg.addEventListener('click', (event) => !this.#opened && this.#canOpen(code(event)) && this.#open(code(event)));
    this.#svg.addEventListener('keydown', (event) => {
      if ((event.key === 'Enter' || event.key === ' ') && !this.#opened && this.#canOpen(code(event))) {
        event.preventDefault();
        this.#open(code(event), { focusBack: true });
      }
    });

    this.#regionTitle = h('span', { className: 'region-map__crumb' });
    this.#toolbar = h('div', { className: 'region-map__toolbar', hidden: true },
      h('button', { type: 'button', className: 'region-map__back', onclick: () => this.#close() }, '‹ All regions'),
      this.#regionTitle,
    );
    this.#explanation = h('p', { className: 'section__explanation' });
    this.#detail = h('div', { className: 'region-map__detail', 'aria-live': 'polite' });
    this.#legend = h('div', { className: 'region-map__legend' });
    this.#table = h('details', { className: 'chart__table' });
    this.#insetNote = h('span', null, ' Shetland is shown in the box.');

    const body = h('div', { className: 'region-map__body' }, h('div', { className: 'region-map__plot' }, this.#toolbar, this.#svg), this.#detail);
    body.addEventListener('keydown', (event) => event.key === 'Escape' && this.#opened && this.#close());

    this.#root.replaceChildren(
      h('h2', null, 'Compared with each region'),
      this.#explanation,
      this.#tabs,
      body,
      this.#legend,
      this.#table,
      h('p', { className: 'section__note' },
        'Boundaries from the ',
        h('a', { href: source.pageUrl, target: '_blank', rel: 'noopener' }, 'ONS Open Geography Portal'),
        '. ',
        ...creditWithLicenceLink(source.attribution),
        this.#insetNote,
      ),
    );
  }

  #choose(section) {
    this.#chosenSection = section;
    this.#draw();
  }

  #activate(code) {
    if (!this.#result) return;
    this.#active = code ?? null;
    this.#level.layer.highlight(this.#active);
    this.#drawDetail();
  }

  #open(code, { focusBack = false } = {}) {
    this.#opened = code;
    this.#active = null;
    this.#draw();
    if (focusBack) this.#toolbar.querySelector('button').focus();
  }

  /** Back to every region, with the one just left in focus so keyboard users keep their place. */
  #close() {
    const code = this.#opened;
    this.#opened = null;
    this.#active = null;
    this.#draw();
    this.#nation.focus(code);
  }

  #draw() {
    const result = this.#result;
    if (!result) return;
    if (this.#opened && !this.#canOpen(this.#opened)) this.#opened = null; // e.g. a measure with no local figures
    for (const input of this.#tabs.querySelectorAll('input')) input.checked = input.value === this.#section;

    const level = this.#level;
    this.#nation.show(!level.local);
    for (const [code, layer] of this.#localLayers) layer.show(code === this.#opened);
    this.#svg.setAttribute('viewBox', level.layer.viewBox);
    this.#svg.setAttribute('aria-label', level.local ? `Map of local authorities in ${level.whole.area.name}` : 'Map of UK regions');
    this.#toolbar.hidden = !level.local;
    this.#insetNote.hidden = !level.layer.hasInset;
    this.#regionTitle.textContent = level.local ? level.whole.area.name : '';
    this.#explanation.textContent = this.#explain(level);

    const figures = new Map(level.figures.map((figure) => [figure.area.code, figure]));
    for (const code of level.layer.codes) {
      const figure = figures.get(code);
      level.layer.paint(code, figure ? regionClass(figure, result.national.median) : null, figure ? this.#summary(figure, result) : 'No figures');
    }
    this.#nation.markYours(this.#ownRegion);
    level.layer.highlight(this.#active);
    this.#drawDetail();
    this.#drawLegend(result, level);
    this.#drawTable(result, level);
  }

  #explain(level) {
    const { explanation, local } = this.#config;
    if (level.local) return local.explanation;
    const opens = local && this.#localFrames.size > 0;
    return opens ? `${explanation} ${local.open}` : explanation;
  }

  /** The area being looked at, else the whole of what is shown: the country, or the region opened. */
  #drawDetail() {
    const result = this.#result;
    if (!result) return;
    const level = this.#level;
    const figure = level.figures.find(({ area }) => area.code === this.#active);
    let content;
    if (figure) content = level.local ? this.#localDetail(figure, result, level.whole) : this.#regionDetail(figure, result, { name: figure.area.name });
    else if (level.local) content = this.#regionDetail(level.whole, result, { name: level.wholeName, canOpen: false });
    else content = this.#nationalDetail(result, level.wholeName);
    this.#detail.replaceChildren(...content.filter(Boolean)); // optional lines are null
  }

  #regionDetail(figure, result, { name, canOpen = this.#canOpen(figure.area.code) }) {
    const yours = figure.area.code === this.#ownRegion;
    const { local } = this.#config;
    let localHint = null;
    if (canOpen) localHint = local.openHint;
    else if (local && this.#localFrames.size && !this.#opened) localHint = local.noLocalFigures;
    return [
      h('p', { className: 'region-map__place' }, name, yours ? h('span', null, 'Where you live') : null),
      ...this.#describe(figure, result, { versusNation: true, hypothetical: !yours }),
      localHint ? h('p', { className: 'region-map__hint' }, localHint) : null,
    ];
  }

  #localDetail(figure, result, region) {
    return [
      h('p', { className: 'region-map__place' }, figure.area.name),
      ...this.#describe(figure, result, { versusNation: true, hypothetical: true, noFigures: this.#config.local.noFigures }),
      this.#estimateNote(figure, region.area.name),
    ];
  }

  #nationalDetail(result, name) {
    return [
      h('p', { className: 'region-map__place' }, name),
      ...this.#describe(result.national, result, { versusNation: false, hypothetical: false }),
    ];
  }

  /**
   * @param {{population: object|null, median: number|null, percentile: number|null}} figure
   * @param {{versusNation: boolean, hypothetical: boolean, noFigures?: string}} options compare with the national figure;
   *   whether your rank is hypothetical (somewhere you don't live)
   */
  #describe({ population, median, percentile }, { value, national }, { versusNation, hypothetical, noFigures = this.#config.noFigures }) {
    const config = this.#config;
    if (!population) return [h('p', { className: 'region-map__hint' }, noFigures)];

    const typical = h('p', { className: 'region-map__figure' }, h('strong', null, formatMoney(median)), h('span', null, config.typical));
    if (value === null) {
      const comparison = versusNation && national.median
        ? h('p', null, h('strong', null, percentDifference(median / national.median - 1)), ` compared with ${possessive(config.nation)} typical ${formatMoney(national.median)}.`)
        : null;
      return [typical, comparison, h('p', { className: 'region-map__hint' }, config.prompt)];
    }
    return [
      typical,
      h('p', null, h('strong', null, signed(value - median)), ` than ${config.comparedWith} (${percentDifference(value / median - 1)}).`),
      h('p', null, hypothetical ? 'You would be in the ' : 'You are in the ', h('strong', null, rankInSentence(percentile)), ` of ${population.label}.`),
    ];
  }

  /** Says so when your rank in a local authority falls outside the percentiles ONS publishes for it. */
  #estimateNote({ area, population, percentile }, regionName) {
    if (!population || percentile === null) return null;
    const published = population.distribution.publishedPoints.map(([p]) => p);
    const [lowest, highest] = [published[0], published.at(-1)];
    if (percentile >= lowest && percentile <= highest) return null;

    const { noun } = this.#config;
    const reason =
      lowest === highest
        ? `ONS publishes only the median ${noun} for ${area.name}`
        : percentile > highest
          ? `ONS publishes ${noun} for ${area.name} only up to the ${formatOrdinal(highest)} percentile`
          : `ONS publishes ${noun} for ${area.name} only from the ${formatOrdinal(lowest)} percentile up`;
    return h('p', { className: 'region-map__hint' }, `An estimate: ${reason}, so beyond that this follows the pattern across ${regionName}.`);
  }

  #summary({ area, population, median, percentile }, { value }) {
    if (!population) return `${area.name}: no figures`;
    const rank = percentile === null || value === null ? '' : `; you would be in the ${rankInSentence(percentile)}`;
    return `${area.name}: typical ${formatMoney(median)}${rank}`;
  }

  #drawLegend(result, level) {
    const byRank = result.value !== null;
    const labels = byRank ? RANK_LEGEND : MEDIAN_LEGEND;
    const swatch = (className) => s('svg', { className: 'region-map__swatch', width: 16, height: 12, 'aria-hidden': 'true' }, s('rect', { width: 16, height: 12, rx: 2, className }));
    const hasMissing = level.layer.codes.length > level.figures.filter(({ population }) => population).length;
    const each = level.local ? 'local authority' : 'region';

    this.#legend.replaceChildren(
      h('p', { className: 'region-map__legend-title' }, byRank ? `Where you would rank in each ${each}` : `Typical ${this.#config.noun} compared with ${possessive(this.#config.nation)}`),
      h('ul', null,
        labels.map((label, index) => h('li', null, swatch(`region-map__region is-class-${index}`), label)),
        hasMissing ? h('li', null, swatch('region-map__region is-missing'), 'No figures') : null,
        this.#ownRegion && !level.local ? h('li', null, swatch('region-map__yours-key'), 'Where you live') : null,
      ),
    );
  }

  #drawTable(result, level) {
    const byRank = result.value !== null;
    const versusNation = (median) => (median === null || !result.national.median ? '—' : percentDifference(median / result.national.median - 1));
    const whole = level.whole;
    this.#table.replaceChildren(
      h('summary', null, 'Show as a table'),
      h('table', null,
        h('thead', null,
          h('tr', null,
            h('th', { scope: 'col' }, level.local ? 'Local authority' : 'Region'),
            h('th', { scope: 'col' }, 'Typical'),
            h('th', { scope: 'col' }, byRank ? 'Your rank' : `Compared with ${this.#config.nation}`),
          ),
        ),
        h('tbody', null,
          level.figures.map(({ area, median, percentile }) =>
            h('tr', null,
              h('th', { scope: 'row' }, area.name),
              h('td', null, median === null ? '—' : formatMoney(median)),
              h('td', null, median === null ? '—' : byRank ? formatRank(percentile) : versusNation(median)),
            ),
          ),
        ),
        whole.median === null
          ? null
          : h('tfoot', null,
              h('tr', null,
                h('th', { scope: 'row' }, level.wholeName),
                h('td', null, formatMoney(whole.median)),
                h('td', null, byRank ? formatRank(whole.percentile) : level.local ? versusNation(whole.median) : '—'),
              ),
            ),
      ),
    );
  }
}
