import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { describeDataChanges, newReleases } from '../scripts/lib/dataChanges.js';
import { formatJson } from '../scripts/lib/formatJson.js';
import { HttpClient } from '../scripts/lib/HttpClient.js';

describe('formatJson', () => {
  it('keeps arrays of plain values and of pairs on one line, and indents the rest', () => {
    const value = { year: 2026, percentiles: [[10, 25_000], [50, 40_911.2]], areas: [{ code: 'E09000007', name: 'Camden' }], empty: [], skipped: undefined };
    assert.equal(formatJson(value), [
      '{',
      '  "year": 2026,',
      '  "percentiles": [[10,25000],[50,40911.2]],',
      '  "areas": [',
      '    {"code": "E09000007", "name": "Camden"}',
      '  ],',
      '  "empty": []',
      '}',
    ].join('\n'));
  });

  it('spreads long objects over several lines', () => {
    const source = { title: 'x'.repeat(60), pageUrl: `https://www.ons.gov.uk/${'y'.repeat(40)}` };
    assert.equal(formatJson(source).split('\n').length, 4);
  });

  it('round-trips through JSON.parse', () => {
    const value = { a: [1, null, 'two'], b: { c: [[1, 2]], d: { e: true } } };
    assert.deepEqual(JSON.parse(formatJson(value)), value);
  });
});

describe('HttpClient', () => {
  const ok = (body) => ({ ok: true, status: 200, json: async () => body });
  const failing = (status) => ({ ok: false, status, headers: new Headers(), body: null });
  const client = (responses) => {
    let calls = 0;
    const fetchImpl = async () => {
      const next = responses[calls++];
      if (next instanceof Error) throw next;
      return next;
    };
    return { http: new HttpClient({ fetchImpl, minIntervalMs: 0, retryDelayMs: 1 }), calls: () => calls };
  };

  it('retries when the connection drops or the server is busy', async () => {
    const dropped = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } });
    const { http, calls } = client([dropped, failing(503), ok({ done: true })]);
    assert.deepEqual(await http.getJson('https://example.test/data'), { done: true });
    assert.equal(calls(), 3);
  });

  it('gives up at once on a missing page', async () => {
    const { http, calls } = client([failing(404), ok({})]);
    await assert.rejects(http.getJson('https://example.test/missing'), /HTTP 404/);
    assert.equal(calls(), 1);
  });
});

describe('describeDataChanges', () => {
  const ashe = (edition, releaseDate) => ({ title: 'ASHE Table 1', edition, releaseDate });
  const snapshot = (generatedAt, source, median) => ({ generatedAt, earnings: { median, sources: [source] }, wealth: { median: 1, sources: [] } });
  const map = (generatedAt, services, path) => ({ generatedAt, source: { services }, regions: [{ code: 'E12000001', path }] });

  it('ignores a run that only changed the download time', () => {
    const files = [
      { file: 'data/ons-snapshot.json', before: snapshot('2026-11-01', ashe('2026 provisional', '2026-10-21T23:00:00Z'), 40_000), after: snapshot('2026-12-01', ashe('2026 provisional', '2026-10-21T23:00:00Z'), 40_000) },
      { file: 'data/uk-regions.json', before: map('2026-11-01', ['Regions_2025'], 'M0 0z'), after: map('2026-12-01', ['Regions_2025'], 'M0 0z') },
    ];
    assert.deepEqual(describeDataChanges(files), []);
  });

  it('names each new release, dated in UK time, and only the sections that changed', () => {
    const before = snapshot('2026-11-01', ashe('2026 provisional', '2026-10-21T23:00:00Z'), 40_000);
    const after = snapshot('2027-11-01', ashe('2027 provisional', '2027-10-26T23:00:00Z'), 41_000);
    assert.deepEqual(describeDataChanges([{ file: 'data/ons-snapshot.json', before, after }]), [
      'data/ons-snapshot.json (earnings): ASHE Table 1: 2027 provisional, released 27 October 2027, replacing 2026 provisional, released 22 October 2026',
    ]);
  });

  it('flags figures that changed without a new release', () => {
    const source = ashe('2026 provisional', '2026-10-21T23:00:00Z');
    const [line] = describeDataChanges([{ file: 'data/ons-snapshot.json', before: snapshot('a', source, 40_000), after: snapshot('b', source, 40_100) }]);
    assert.match(line, /^data\/ons-snapshot\.json \(earnings\): the figures changed without a new release/);
  });

  it('says where new boundaries come from', () => {
    assert.deepEqual(
      describeDataChanges([{ file: 'data/uk-regions.json', before: map('a', ['Regions_2025'], 'M0 0z'), after: map('b', ['Regions_2026'], 'M0 1z') }]),
      ['data/uk-regions.json: boundaries now from Regions_2026 (was Regions_2025)'],
    );
  });

  it('marks a source that was not there before', () => {
    assert.deepEqual(newReleases([], [{ title: 'HBAI', edition: 'FYE 2026' }]), ['HBAI: FYE 2026 (new source)']);
  });
});
