#!/usr/bin/env node
/**
 * Downloads the newest ONS boundaries and draws the two maps the app shows:
 *
 * - data/uk-regions.json: England's regions and the UK's other nations, one SVG
 *   path each, keyed by GSS code;
 * - data/gb-local-authorities.json: for each region of Great Britain, its local
 *   authorities, drawn to fill a frame the size of the UK map so that the region
 *   can be shown on its own. ONS publishes no local pay for Northern Ireland.
 *
 *   npm run update-map
 */
import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGIONS, regionName, SCOTLAND } from '../src/config/regions.js';
import { formatJson } from './lib/formatJson.js';
import { bounds, fitFrame, polygonsOf, ringArea, simplifyRing, svgPath } from './lib/geometry.js';
import { HttpClient } from './lib/HttpClient.js';
import { OnsGeoportalClient } from './publishers/OnsGeoportalClient.js';

const DATA_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../data');

const SERVICES = Object.freeze({
  // Ultra-generalised (BUC): the coarsest ONS publishes, plenty for the whole UK
  regions: /^Regions_December_(\d{4})_Boundaries_EN_BUC$/,
  countries: /^Countries_December_(\d{4})_Boundaries_UK_BUC$/,
  // Super-generalised (BSC): detailed enough to draw one region at a time
  localAuthorities: /^Local_Authority_Districts_(?:May|December|DEC)_(\d{4})_Boundaries_UK_BSC$/,
  // The region of each English local authority; Wales and Scotland are a region each
  englishRegions: /^LAD(\d{2})_RGN\1_EN_LU(?:_v\d+)?$/,
});

const NATIONS_BY_PREFIX = Object.freeze({ W: 'W92000004', S: 'S92000003' });

/**
 * Both maps are drawn in "units": a kilometre on the UK map. A region's map is the
 * same width in units, so lines and hatching look alike at either level.
 */
const MARGIN = 4;
const TOLERANCE = 0.9; //              units: well under a pixel at the sizes the maps are drawn
const SMALLEST_ISLAND = { uk: 30, local: 16 }; // square units: drops islets too small to see or hover
const METRES_PER_UNIT_UK = 1_000;

/**
 * Shetland sits far north of everything else, so it is drawn in a box in the North Sea, as is
 * usual: east of Scotland on the UK map, and just east of Orkney on Scotland's own map.
 */
const SHETLAND = Object.freeze({ north: 1_060_000, padding: 8_000, shift: { uk: [170_000, -205_000], scotland: [10_000, -186_000] } });

const codeOf = (properties, pattern) => Object.entries(properties).find(([key]) => pattern.test(key))?.[1];
const pointsOf = (areas) => areas.flatMap(({ polygons }) => polygons.flat(2));
const largest = (polygons) => polygons.reduce((best, polygon) => (ringArea(polygon[0]) > ringArea(best[0]) ? polygon : best));

/** Drops islands and lakes smaller than `smallest` square metres, but never a whole area. */
function dropIslands(polygons, smallest) {
  const big = (ring) => ringArea(ring) >= smallest;
  const kept = polygons.filter(([outer]) => big(outer));
  return (kept.length ? kept : [largest(polygons)]).map(([outer, ...holes]) => [outer, ...holes.filter(big)]);
}

/** Moves Shetland's polygons by `shift` metres. Returns the outer rings moved. */
function moveShetland(areas, [dx, dy]) {
  const moved = areas.flatMap(({ polygons }) => polygons.filter(([outer]) => bounds(outer).minY > SHETLAND.north));
  for (const ring of moved.flat()) ring.forEach(([x, y], i) => (ring[i] = [x + dx, y + dy]));
  return new Set(moved.map(([outer]) => outer));
}

const padded = ({ minX, minY, maxX, maxY }, padding) => ({ minX: minX - padding, minY: minY - padding, maxX: maxX + padding, maxY: maxY + padding });

/**
 * Draws areas into a frame: drops islands too small to see at the frame's scale,
 * simplifies outlines to its resolution and writes one SVG path per area.
 * @param {Array<{code: string, polygons: number[][][][]}>} areas in British National Grid metres
 * @param {object} options
 * @param {(box: object) => ReturnType<typeof fitFrame>} options.frameFor
 * @param {number} options.smallestIsland in square units
 * @param {number[]|null} [options.shetland] where to move Shetland, when the areas include it
 */
function draw(areas, { frameFor, smallestIsland, shetland: shetlandShift = null }) {
  const moved = shetlandShift ? moveShetland(areas, shetlandShift) : new Set();
  const roughScale = frameFor(bounds(pointsOf(areas))).scale;
  const kept = areas.map(({ code, polygons }) => ({ code, polygons: dropIslands(polygons, smallestIsland / roughScale ** 2) }));

  const shetland = kept.flatMap(({ polygons }) => polygons.filter(([outer]) => moved.has(outer)));
  const inset = shetland.length ? padded(bounds(shetland.flat(2)), SHETLAND.padding) : null;
  const corners = inset ? [[inset.minX, inset.minY], [inset.maxX, inset.maxY]] : [];
  const frame = frameFor(bounds([...pointsOf(kept), ...corners]));

  const insets = [];
  if (inset) {
    const [left, top] = frame.project([inset.minX, inset.maxY]);
    const [right, bottom] = frame.project([inset.maxX, inset.minY]);
    insets.push({ x: Math.round(left), y: Math.round(top), width: Math.round(right - left), height: Math.round(bottom - top) });
  }

  return {
    width: frame.width,
    height: frame.height,
    insets,
    areas: kept.map(({ code, polygons }) => ({
      code,
      path: svgPath(polygons.flat().map((ring) => simplifyRing(ring, TOLERANCE / frame.scale).map(frame.project))),
    })),
  };
}

async function regionShapes(geoportal, log) {
  const shapes = new Map();
  const services = [];
  for (const pattern of [SERVICES.regions, SERVICES.countries]) {
    const service = await geoportal.latestService(pattern);
    log(service.name);
    services.push(service.name);
    for (const feature of await geoportal.features(service.name)) {
      const code = codeOf(feature.properties, /^(RGN|CTRY)\d{2}CD$/);
      if (regionName(code)) shapes.set(code, polygonsOf(feature.geometry));
    }
  }
  const missing = REGIONS.filter(({ code }) => !shapes.has(code)).map(({ name }) => name);
  if (missing.length) throw new Error(`No boundary for ${missing.join(', ')}`);
  return { services, areas: REGIONS.map(({ code }) => ({ code, polygons: shapes.get(code) })) };
}

/** Great Britain's local authorities, grouped by region. */
async function localAuthorityShapes(geoportal, log) {
  const boundaries = await geoportal.latestService(SERVICES.localAuthorities);
  const lookup = await geoportal.latestService(SERVICES.englishRegions);
  log(`${boundaries.name}, ${lookup.name}`);

  const englishRegions = new Map(
    (await geoportal.features(lookup.name)).map(({ properties }) => [codeOf(properties, /^LAD\d{2}CD$/), codeOf(properties, /^RGN\d{2}CD$/)]),
  );
  const byRegion = new Map();
  for (const feature of await geoportal.features(boundaries.name)) {
    const code = codeOf(feature.properties, /^LAD\d{2}CD$/);
    if (code.startsWith('N')) continue;
    const region = englishRegions.get(code) ?? NATIONS_BY_PREFIX[code[0]];
    if (!regionName(region)) throw new Error(`No region for local authority ${code} in ${lookup.name}`);
    if (!byRegion.has(region)) byRegion.set(region, []);
    byRegion.get(region).push({ code, polygons: polygonsOf(feature.geometry) });
  }
  return { services: [boundaries.name, lookup.name], byRegion };
}

const source = (services) => ({
  title: 'ONS Open Geography Portal boundaries',
  services,
  pageUrl: 'https://geoportal.statistics.gov.uk/',
  attribution: `Source: Office for National Statistics licensed under the Open Government Licence v.3.0. Contains OS data © Crown copyright and database right ${new Date().getFullYear()}.`,
});

async function save(fileName, map, log) {
  const json = `${formatJson(map)}\n`;
  await writeFile(resolve(DATA_DIR, fileName), json);
  log(`Wrote data/${fileName} (${(json.length / 1024).toFixed(0)} KB)`);
}

async function main() {
  const log = (message) => console.log(message);
  const geoportal = new OnsGeoportalClient({ http: new HttpClient({ log, minIntervalMs: 250 }) });
  const generatedAt = new Date().toISOString();

  const regions = await regionShapes(geoportal, log);
  const uk = draw(regions.areas, {
    frameFor: (box) =>
      fitFrame(box, { width: Math.ceil((box.maxX - box.minX) / METRES_PER_UNIT_UK) + 2 * MARGIN, maxHeight: Infinity, margin: MARGIN }),
    smallestIsland: SMALLEST_ISLAND.uk,
    shetland: SHETLAND.shift.uk,
  });
  await save('uk-regions.json', { generatedAt, source: source(regions.services), width: uk.width, height: uk.height, insets: uk.insets, regions: uk.areas }, log);

  const local = await localAuthorityShapes(geoportal, log);
  const frameFor = (box) => fitFrame(box, { width: uk.width, maxHeight: uk.height, margin: MARGIN });
  await save('gb-local-authorities.json', {
    generatedAt,
    source: source(local.services),
    regions: REGIONS.filter(({ code }) => local.byRegion.has(code)).map(({ code }) => ({
      code,
      ...draw(local.byRegion.get(code), { frameFor, smallestIsland: SMALLEST_ISLAND.local, shetland: code === SCOTLAND ? SHETLAND.shift.scotland : null }),
    })),
  }, log);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
