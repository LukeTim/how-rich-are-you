import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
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
