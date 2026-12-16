import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { bounds, fitFrame, polygonsOf, ringArea, simplifyLine, simplifyRing, svgPath } from '../scripts/lib/geometry.js';
import { OnsGeoportalClient } from '../scripts/publishers/OnsGeoportalClient.js';
import { createRegionalBreakdowns, SECTIONS } from '../src/comparisons/catalogue.js';
import { RegionalBreakdown } from '../src/comparisons/RegionalBreakdown.js';
import { REGIONS } from '../src/config/regions.js';
import { Distribution } from '../src/domain/Distribution.js';
import { createProfile } from '../src/domain/profile.js';
import { grossAnnualPay } from '../src/comparisons/measures.js';
import { regionClass } from '../src/ui/RegionMap.js';

const square = [[0, 0], [10, 0], [10, 10], [0, 10]];

describe('geometry', () => {
  it('reads Polygon and MultiPolygon rings without their closing points', () => {
    assert.deepEqual(polygonsOf({ type: 'Polygon', coordinates: [[...square, [0, 0]]] }), [[square]]);
    assert.equal(polygonsOf({ type: 'MultiPolygon', coordinates: [[[...square, [0, 0]]], [[...square, [0, 0]]]] }).length, 2);
    assert.throws(() => polygonsOf({ type: 'Point', coordinates: [0, 0] }), /Unsupported/);
  });

  it('measures ring area and bounds', () => {
    assert.equal(ringArea(square), 100);
    assert.equal(ringArea([...square].reverse()), 100);
    assert.deepEqual(bounds(square), { minX: 0, minY: 0, maxX: 10, maxY: 10 });
  });

  it('drops points closer to the line than the tolerance and keeps corners', () => {
    const wobbly = [[0, 0], [5, 0.2], [10, 0], [10, 5], [10, 10]];
    assert.deepEqual(simplifyLine(wobbly, 0.5), [[0, 0], [10, 0], [10, 10]]);
    const ring = [[0, 0], [5, 0.1], [10, 0], [10, 5.1], [10, 10], [5, 10], [0, 10], [0.1, 5]];
    assert.deepEqual(simplifyRing(ring, 0.5), square);
  });

  it('writes rounded SVG paths in relative steps, merging points that round together', () => {
    assert.equal(svgPath([[[0.2, 0], [0.4, 0], [10, 0], [10, 10]]]), 'M0 0l10 0 0 10z');
    assert.equal(svgPath([[[5, 5], [2, 5], [2, 1]], [[0, 0], [1, 0], [1, 1]]]), 'M5 5l-3 0 0-4zM0 0l1 0 0 1z');
    assert.equal(svgPath([[[0.25, 0], [1.5, 0], [1.5, 1]]], 1), 'M0.3 0l1.2 0 0 1z');
    assert.equal(svgPath([[[0, 0], [0.1, 0.1]]]), '');
  });

  it('fits a box into a frame of fixed width, centred across, with north at the top', () => {
    const tall = fitFrame({ minX: 0, minY: 0, maxX: 100, maxY: 200 }, { width: 100, maxHeight: 108, margin: 4 });
    assert.deepEqual([tall.scale, tall.width, tall.height], [0.5, 100, 108]);
    assert.deepEqual(tall.project([0, 200]), [25, 4]);
    assert.deepEqual(tall.project([100, 0]), [75, 104]);
    const wide = fitFrame({ minX: 0, minY: 0, maxX: 200, maxY: 50 }, { width: 108, maxHeight: Infinity, margin: 4 });
    assert.deepEqual([wide.scale, wide.height], [0.5, 33]);
  });
});

describe('OnsGeoportalClient', () => {
  const http = (responses) => ({ getJson: async (url) => responses.find(([pattern]) => pattern.test(url))[1] });

  it('picks the newest matching boundary service', async () => {
    const client = new OnsGeoportalClient({
      http: http([[/\?f=json$/, { services: [{ name: 'Regions_December_2024_Boundaries_EN_BUC' }, { name: 'Regions_December_2025_Boundaries_EN_BUC' }, { name: 'Regions_December_2025_Boundaries_EN_BGC' }] }]]),
    });
    const service = await client.latestService(/^Regions_December_(\d{4})_Boundaries_EN_BUC$/);
    assert.deepEqual(service, { name: 'Regions_December_2025_Boundaries_EN_BUC', year: 2025 });
    await assert.rejects(client.latestService(/^Nothing_(\d{4})$/), /No ONS Geoportal service/);
  });

  it('prefers the later version of a lookup published twice in a year', async () => {
    const client = new OnsGeoportalClient({ http: http([[/\?f=json$/, { services: [{ name: 'LAD25_RGN25_EN_LU' }, { name: 'LAD25_RGN25_EN_LU_v2' }, { name: 'LAD24_RGN24_EN_LU' }] }]]) });
    assert.equal((await client.latestService(/^LAD(\d{2})_RGN\1_EN_LU(?:_v\d+)?$/)).name, 'LAD25_RGN25_EN_LU_v2');
  });

  it('refuses a partial answer', async () => {
    const client = new OnsGeoportalClient({ http: { getJson: async () => ({ features: [{}], properties: { exceededTransferLimit: true } }) } });
    await assert.rejects(client.features('Big'), /more features than one request returns/);
  });

  it('asks for features in British National Grid', async () => {
    let requested;
    const client = new OnsGeoportalClient({ http: { getJson: async (url) => ((requested = url), { features: [{ properties: {}, geometry: {} }] }) } });
    assert.equal((await client.features('Regions')).length, 1);
    assert.match(requested, /Regions\/FeatureServer\/0\/query\?.*outSR=27700.*f=geojson/);
  });
});

describe('RegionalBreakdown', () => {
  const distribution = (median) => new Distribution([[10, median / 2], [50, median], [90, median * 2]]);
  const population = (label, median) => ({ label, distribution: distribution(median), period: 'test', sources: [] });
  const breakdown = new RegionalBreakdown({
    section: SECTIONS.pay,
    measure: grossAnnualPay,
    regional: (profile, code) => (code === 'N92000002' ? null : population(code, code === 'E12000007' ? 40_000 : 30_000)),
    national: () => population('UK', 32_000),
  });

  it('gives every region’s typical value and your rank there', () => {
    const result = breakdown.compare(createProfile({ salary: 40_000 }));
    assert.equal(result.regions.length, REGIONS.length);
    assert.equal(result.national.median, 32_000);
    assert.equal(result.national.population.label, 'UK');
    const london = result.regions.find(({ area }) => area.code === 'E12000007');
    assert.equal(london.median, 40_000);
    assert.equal(london.percentile, 50);
    const northernIreland = result.regions.find(({ area }) => area.code === 'N92000002');
    assert.deepEqual([northernIreland.population, northernIreland.median, northernIreland.percentile], [null, null, null]);
  });

  it('still gives typical values when you have not entered yours', () => {
    const result = breakdown.compare(createProfile({}));
    assert.equal(result.value, null);
    assert.ok(result.regions.every(({ percentile }) => percentile === null));
    assert.equal(result.national.percentile, null);
    assert.equal(result.regions[0].median, 30_000);
    assert.deepEqual(result.localAreas, [], 'no local areas unless the measure has them');
  });

  it('gives local areas too, for measures published locally', () => {
    const camden = { code: 'E09000007', name: 'Camden', region: 'E12000007' };
    const orkney = { code: 'S12000023', name: 'Orkney Islands', region: 'S92000003' };
    const local = new RegionalBreakdown({
      section: SECTIONS.pay,
      measure: grossAnnualPay,
      regional: () => population('region', 30_000),
      national: () => population('UK', 32_000),
      local: () => [{ area: camden, population: population('Camden', 60_000) }, { area: orkney, population: null }],
    });
    const { localAreas } = local.compare(createProfile({ salary: 60_000 }));
    assert.deepEqual(localAreas.map(({ area, median, percentile }) => [area.name, median, percentile]), [['Camden', 60_000, 50], ['Orkney Islands', null, null]]);
  });
});

describe('regionClass', () => {
  it('places you by your rank when you gave a value', () => {
    assert.deepEqual([5, 25, 50, 75, 99.5, 100].map((percentile) => regionClass({ percentile, median: 1 }, 1)), [0, 1, 2, 3, 4, 4]);
  });

  it('otherwise compares the region’s typical value with the national one', () => {
    const at = (median) => regionClass({ percentile: null, median }, 100);
    assert.deepEqual([80, 95, 100, 102, 105, 120].map(at), [0, 1, 2, 2, 3, 4]);
    assert.equal(regionClass({ percentile: null, median: null }, 100), null);
  });
});

describe('committed map and data', () => {
  const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url)));
  const map = read('uk-regions.json');
  const localMap = read('gb-local-authorities.json');
  const snapshot = read('ons-snapshot.json');
  const PATH = /^(M\d+ \d+l[-\d ]+z)+$/;

  it('has an outline for every region', () => {
    assert.deepEqual(map.regions.map(({ code }) => code), REGIONS.map(({ code }) => code));
    for (const { path } of map.regions) assert.match(path, PATH);
    assert.ok(map.width > 0 && map.height > map.width);
    assert.equal(map.insets.length, 1, 'Shetland');
    assert.match(map.source.attribution, /Open Government Licence/);
  });

  it('draws each region of Great Britain with its local authorities, at the width of the UK map', () => {
    const regions = REGIONS.filter(({ code }) => !code.startsWith('N')).map(({ code }) => code);
    assert.deepEqual(localMap.regions.map(({ code }) => code), regions);
    for (const frame of localMap.regions) {
      assert.equal(frame.width, map.width);
      assert.ok(frame.height <= map.height);
      for (const { path } of frame.areas) assert.match(path, PATH);
    }
    assert.equal(localMap.regions.find(({ code }) => code === 'S92000003').insets.length, 1, 'Shetland');
    assert.match(localMap.source.attribution, /Open Government Licence/);
  });

  it('has an outline for every local authority in the data, in the region the data puts it in', () => {
    const drawn = localMap.regions.flatMap(({ code: region, areas }) => areas.map(({ code }) => `${code} ${region}`)).sort();
    const listed = snapshot.earnings.localAuthorities.map(({ code, region }) => `${code} ${region}`).sort();
    assert.deepEqual(drawn, listed);
  });

  it('gives typical values for every region except Northern Ireland’s wealth', async () => {
    const { createOnsData } = await import('../src/data/loadOnsData.js');
    const profile = createProfile({ salary: 40_000, household: { income: 40_000, adults: 2 }, wealth: { savings: 100_000 } });
    const results = createRegionalBreakdowns(createOnsData(snapshot)).map((breakdown) => breakdown.compare(profile));
    assert.deepEqual(results.map(({ section }) => section), [SECTIONS.pay, SECTIONS.householdIncome, SECTIONS.wealth]);
    const missing = results.flatMap(({ section, regions }) => regions.filter(({ median }) => median === null).map(({ area }) => `${section}:${area.name}`));
    assert.deepEqual(missing, ['wealth:Northern Ireland']);

    const [pay, ...others] = results;
    assert.equal(pay.localAreas.length, 350);
    assert.ok(pay.localAreas.filter(({ median }) => median !== null).length > 340);
    assert.ok(others.every(({ localAreas }) => localAreas.length === 0));
  });
});
