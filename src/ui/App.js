/**
 * Connects the form to the results: every profile change runs the comparisons
 * and hands each view the results it shows.
 */
export class App {
  #engine;
  #form;
  #headline;
  #sections;
  #regions;

  /**
   * @param {object} deps
   * @param {{compare(profile): Array<object>}} deps.engine
   * @param {{read(): object, onChange(listener): void}} deps.form
   * @param {{render(results): void}} deps.headline
   * @param {Map<string, {render(results): void}>} deps.sections views keyed by section id
   * @param {{breakdowns: Array<{compare(profile): object}>, view: {render(results, ownRegion): void}}} [deps.regions]
   *   each measure across every region, and the map that shows them
   */
  constructor({ engine, form, headline, sections, regions = null }) {
    this.#engine = engine;
    this.#form = form;
    this.#headline = headline;
    this.#sections = sections;
    this.#regions = regions;
  }

  start() {
    this.#form.onChange((profile) => this.#show(profile));
    this.#show(this.#form.read());
  }

  #show(profile) {
    const results = this.#engine.compare(profile);
    this.#headline.render(results);
    for (const [sectionId, view] of this.#sections) {
      view.render(results.filter((result) => result.section === sectionId));
    }
    if (this.#regions) {
      const { breakdowns, view } = this.#regions;
      view.render(breakdowns.map((breakdown) => breakdown.compare(profile)), profile.region);
    }
  }
}
