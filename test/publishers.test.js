import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GovUkClient } from '../scripts/publishers/GovUkClient.js';
import { OnsWebsiteClient } from '../scripts/publishers/OnsWebsiteClient.js';
import { WorkbookFetcher } from '../scripts/WorkbookFetcher.js';

/** Stands in for HttpClient: serves canned JSON by URL and records requests. */
function fakeHttp(responses) {
  const requested = [];
  return {
    requested,
    getJson: async (url) => {
      requested.push(url);
      if (!(url in responses)) throw new Error(`Unexpected request: ${url}`);
      return responses[url];
    },
    getBytes: async (url) => Buffer.from(`bytes of ${url}`),
  };
}

describe('OnsWebsiteClient', () => {
  it('follows a dataset page to its newest release and lists the files', async () => {
    const http = fakeHttp({
      'https://ons.test/datasets/wealth/data': {
        description: { title: 'Total wealth' },
        datasets: [{ uri: '/datasets/wealth/2022' }, { uri: '/datasets/wealth/2020' }],
      },
      'https://ons.test/datasets/wealth/2022/data': {
        description: { edition: 'April 2020 to March 2022', releaseDate: '2025-01-24T00:00:00.000Z' },
        downloads: [{ file: 'tables.xlsx' }],
      },
    });
    const release = await new OnsWebsiteClient({ http, baseUrl: 'https://ons.test' }).latestRelease('/datasets/wealth');

    assert.deepEqual(release, {
      title: 'Total wealth',
      edition: 'April 2020 to March 2022',
      releaseDate: '2025-01-24T00:00:00.000Z',
      pageUrl: 'https://ons.test/datasets/wealth/2022',
      files: [{ name: 'tables.xlsx', url: 'https://ons.test/file?uri=/datasets/wealth/2022/tables.xlsx' }],
    });
  });
});

describe('GovUkClient', () => {
  const http = fakeHttp({
    'https://gov.test/api/content/government/collections/hbai': {
      links: {
        documents: [
          { title: 'Households below average income: for financial years ending 1995 to 2024', base_path: '/hbai-2024', public_updated_at: '2025-03-27T09:30:00Z' },
          { title: 'How low income is measured', base_path: '/method', public_updated_at: '2026-03-26T09:30:00Z' },
          { title: 'Households below average income: for financial years ending 1995 to 2025', base_path: '/hbai-2025', public_updated_at: '2026-03-26T09:30:00Z' },
        ],
      },
    },
    'https://gov.test/api/content/hbai-2025': {
      title: 'Households below average income: for financial years ending 1995 to 2025',
      first_published_at: '2026-03-26T09:30:00Z',
      details: {
        attachments: [
          { title: 'Report' },
          { title: 'HBAI data tables', url: 'https://assets.gov.test/media/abc/hbai-data_tables-2025.zip' },
        ],
      },
    },
  });

  it('finds the newest matching release in a collection and lists its attachments', async () => {
    const client = new GovUkClient({ http, baseUrl: 'https://gov.test' });
    const release = await client.latestRelease({ collection: '/government/collections/hbai', title: /^Households below average income/ });

    assert.equal(release.pageUrl, 'https://gov.test/hbai-2025');
    assert.equal(release.releaseDate, '2026-03-26T09:30:00Z');
    assert.deepEqual(release.files, [{ name: 'hbai-data_tables-2025.zip', url: 'https://assets.gov.test/media/abc/hbai-data_tables-2025.zip' }]);
  });

  it('says so when nothing in the collection matches', async () => {
    const client = new GovUkClient({ http, baseUrl: 'https://gov.test' });
    await assert.rejects(client.latestRelease({ collection: '/government/collections/hbai', title: /^Nothing/ }), /No release matching/);
  });
});

describe('WorkbookFetcher', () => {
  const release = (files) => ({ title: 'A dataset', edition: '2025', releaseDate: null, pageUrl: 'https://example.test/page', files });

  it('asks the named publisher and opens the matching download', async () => {
    const asked = [];
    const publishers = {
      ons: {
        latestRelease: async (locator) => {
          asked.push(locator);
          return release([{ name: 'notes.pdf', url: 'u1' }, { name: 'tables.csv', url: 'u2' }]);
        },
        download: async () => Buffer.alloc(0),
      },
    };
    const fetcher = new WorkbookFetcher(publishers);

    // The .csv is picked by `file`, then refused by openWorkbook: proof that the right download reached the reader.
    await assert.rejects(fetcher.fetch({ publisher: 'ons', release: '/datasets/x', file: /\.csv$/ }), /Unsupported spreadsheet format: tables\.csv/);
    assert.deepEqual(asked, ['/datasets/x']);
  });

  it('rejects unknown publishers and releases without a matching file', async () => {
    const fetcher = new WorkbookFetcher({ ons: { latestRelease: async () => release([]), download: async () => Buffer.alloc(0) } });
    await assert.rejects(fetcher.fetch({ publisher: 'nope', release: '/x' }), /Unknown publisher "nope"/);
    await assert.rejects(fetcher.fetch({ publisher: 'ons', release: '/x' }), /No file matching/);
  });
});
