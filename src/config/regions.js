/**
 * UK regions and nations, keyed by their ONS (GSS) codes.
 * Shared by the data pipeline (to map source labels to codes) and the UI.
 */
export const REGIONS = Object.freeze([
  { code: 'E12000001', name: 'North East' },
  { code: 'E12000002', name: 'North West' },
  { code: 'E12000003', name: 'Yorkshire and The Humber' },
  { code: 'E12000004', name: 'East Midlands' },
  { code: 'E12000005', name: 'West Midlands' },
  { code: 'E12000006', name: 'East of England' },
  { code: 'E12000007', name: 'London' },
  { code: 'E12000008', name: 'South East' },
  { code: 'E12000009', name: 'South West' },
  { code: 'W92000004', name: 'Wales' },
  { code: 'S92000003', name: 'Scotland' },
  { code: 'N92000002', name: 'Northern Ireland' },
]);

/** Scotland sets its own income tax rates. */
export const SCOTLAND = 'S92000003';

const normalise = (label) =>
  String(label).toLowerCase().replace(/&/g, 'and').replace(/\bof england\b/, '').replace(/[^a-z]+/g, ' ').trim();

const CODES_BY_NAME = new Map(REGIONS.map(({ code, name }) => [normalise(name), code]));

/** Maps an ONS region label (e.g. "Yorkshire & the Humber", "East") to its GSS code, or null. */
export function regionCodeFromLabel(label) {
  return CODES_BY_NAME.get(normalise(label)) ?? null;
}

export function regionName(code) {
  return REGIONS.find((region) => region.code === code)?.name ?? null;
}
