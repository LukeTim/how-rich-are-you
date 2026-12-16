/**
 * Reads boundary files from the ONS Open Geography Portal, which serves them
 * as ArcGIS feature services named like "Regions_December_2025_Boundaries_EN_BUC".
 */
export class OnsGeoportalClient {
  #http;
  #servicesUrl;

  /**
   * @param {{http: {getJson(url: string): Promise<any>}, servicesUrl?: string}} deps
   */
  constructor({ http, servicesUrl = 'https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services' }) {
    this.#http = http;
    this.#servicesUrl = servicesUrl;
  }

  /**
   * The newest service whose name matches `pattern`, judged by the year it captures.
   * @param {RegExp} pattern with one capture group for the year
   * @returns {Promise<{name: string, year: number}>}
   */
  async latestService(pattern) {
    const { services = [] } = await this.#http.getJson(`${this.#servicesUrl}?f=json`);
    const matches = services
      .map(({ name }) => ({ name, match: pattern.exec(name) }))
      .filter(({ match }) => match)
      .map(({ name, match }) => ({ name, year: Number(match[1]) }))
      .sort((a, b) => b.year - a.year || b.name.localeCompare(a.name)); // on a tie, the later version (_v2)
    if (!matches.length) throw new Error(`No ONS Geoportal service matches ${pattern}`);
    return matches[0];
  }

  /**
   * Every feature of a service as GeoJSON, in British National Grid metres (EPSG:27700).
   * Lookup tables come back the same way, with null geometry.
   * @returns {Promise<Array<{properties: object, geometry: {type: string, coordinates: any}}>>}
   */
  async features(serviceName) {
    const query = new URLSearchParams({ where: '1=1', outFields: '*', outSR: '27700', f: 'geojson' });
    const { features, properties } = await this.#http.getJson(`${this.#servicesUrl}/${serviceName}/FeatureServer/0/query?${query}`);
    if (!features?.length) throw new Error(`${serviceName} returned no features`);
    if (properties?.exceededTransferLimit) throw new Error(`${serviceName} has more features than one request returns`);
    return features;
  }
}
