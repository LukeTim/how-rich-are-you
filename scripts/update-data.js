#!/usr/bin/env node
/**
 * Downloads the latest ONS releases (and the DWP table used to place
 * regions within them) and writes data/ons-snapshot.json, the only data file
 * the web app reads.
 *
 *   npm run update-data
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatJson } from './lib/formatJson.js';
import { HttpClient } from './lib/HttpClient.js';
import { GovUkClient } from './publishers/GovUkClient.js';
import { OnsWebsiteClient } from './publishers/OnsWebsiteClient.js';
import { SNAPSHOT_SECTIONS } from './sources.js';
import { WorkbookFetcher } from './WorkbookFetcher.js';

const OUTPUT_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../data/ons-snapshot.json');

async function buildSection({ key, workbooks: specs, extract }, fetcher, log) {
  log(`\n${key}`);
  const workbooks = {};
  const sources = [];
  for (const [name, spec] of Object.entries(specs)) {
    const { workbook, source } = await fetcher.fetch(spec);
    workbooks[name] = workbook;
    sources.push(source);
  }
  return { ...extract(workbooks), sources };
}

async function main() {
  const log = (message) => console.log(message);
  const fetcher = new WorkbookFetcher(
    {
      ons: new OnsWebsiteClient({ http: new HttpClient({ log }) }),
      govUk: new GovUkClient({ http: new HttpClient({ log, minIntervalMs: 250 }) }),
    },
    { log },
  );

  const snapshot = { generatedAt: new Date().toISOString() };
  for (const section of SNAPSHOT_SECTIONS) {
    snapshot[section.key] = await buildSection(section, fetcher, log);
  }

  await mkdir(dirname(OUTPUT_FILE), { recursive: true });
  await writeFile(OUTPUT_FILE, `${formatJson(snapshot)}\n`);
  log(`\nWrote ${OUTPUT_FILE}`);
}

main().catch((error) => {
  console.error(`\nData update failed: ${error.message}`);
  process.exitCode = 1;
});
