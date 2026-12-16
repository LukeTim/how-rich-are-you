import { s } from './dom.js';

/**
 * One level of the region map, drawn as a group in its SVG: the UK's regions,
 * or one region's local authorities. Each area is a focusable path keyed by its
 * GSS code, coloured by class; two outlines sit on top, for the area being
 * looked at and for your own.
 */
export class MapLayer {
  #frame;
  #group;
  #paths = new Map();
  #highlight;
  #yours;

  /**
   * @param {{width: number, height: number, insets?: Array<{x: number, y: number, width: number, height: number}>,
   *          areas: Array<{code: string, path: string}>}} frame as written by scripts/update-map.js
   * @param {string} [className]
   */
  constructor(frame, className = '') {
    this.#frame = frame;
    this.#group = s('g', { className: `region-map__layer ${className}`.trim() },
      (frame.insets ?? []).map(({ x, y, width, height }) => s('rect', { className: 'region-map__inset', x, y, width, height, rx: 4 })),
      frame.areas.map(({ code, path }) => {
        const element = s('path', { d: path, className: 'region-map__region', tabindex: 0, 'data-code': code });
        this.#paths.set(code, element);
        return element;
      }),
      (this.#yours = s('path', { className: 'region-map__yours', 'aria-hidden': 'true' })),
      (this.#highlight = s('path', { className: 'region-map__highlight', 'aria-hidden': 'true' })),
    );
  }

  get element() {
    return this.#group;
  }

  get viewBox() {
    return `0 0 ${this.#frame.width} ${this.#frame.height}`;
  }

  get codes() {
    return [...this.#paths.keys()];
  }

  /** Whether part of the map is moved into a box (Shetland). */
  get hasInset() {
    return Boolean(this.#frame.insets?.length);
  }

  show(visible) {
    this.#group.toggleAttribute('hidden', !visible);
  }

  /**
   * @param {string} code
   * @param {number|null} classIndex 0 (well below typical) to 4 (well above), or null for no figures
   * @param {string} label what a screen reader says for the area
   */
  paint(code, classIndex, label) {
    const path = this.#paths.get(code);
    path.setAttribute('class', `region-map__region ${classIndex === null ? 'is-missing' : `is-class-${classIndex}`}`);
    path.setAttribute('aria-label', label);
  }

  highlight(code) {
    this.#highlight.setAttribute('d', this.#outline(code));
  }

  markYours(code) {
    this.#yours.setAttribute('d', this.#outline(code));
  }

  focus(code) {
    this.#paths.get(code)?.focus();
  }

  #outline(code) {
    return this.#paths.get(code)?.getAttribute('d') ?? '';
  }
}
