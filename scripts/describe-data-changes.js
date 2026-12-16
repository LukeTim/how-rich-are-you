#!/usr/bin/env node
/**
 * Lists what changed in data/ since a commit (HEAD by default), one Markdown
 * bullet per change. Prints nothing when only the download timestamps changed,
 * which is how the monthly update decides whether to open a pull request.
 *
 *   node scripts/describe-data-changes.js [commit]
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeDataChanges } from './lib/dataChanges.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['data/ons-snapshot.json', 'data/uk-regions.json', 'data/gb-local-authorities.json'];

/** The file as it was in `commit`, or null if it wasn't there. */
function committed(commit, file) {
  try {
    const text = execFileSync('git', ['show', `${commit}:${file}`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const commit = process.argv[2] ?? 'HEAD';
const files = await Promise.all(FILES.map(async (file) => ({
  file,
  before: committed(commit, file),
  after: JSON.parse(await readFile(resolve(ROOT, file), 'utf8')),
})));

for (const line of describeDataChanges(files)) console.log(`- ${line}`);
