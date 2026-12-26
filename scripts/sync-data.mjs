#!/usr/bin/env node
// Copy the official schedule data published by PaperSeason-Web into src/data.
//
//   node scripts/sync-data.mjs          download, verify and write
//   node scripts/sync-data.mjs --dry    download and verify only
//
// src/data holds a mirror of the Web repository's data directory, so the files
// are written exactly as published. labels.json, preparation.json and
// ui-text.json belong to this app and are never touched.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE =
  process.env.PAPERSEASON_WEB_DATA ??
  'https://raw.githubusercontent.com/OpenProjectArchive/PaperSeason-Web/main/data';
const TARGET = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');
const DRY = process.argv.includes('--dry');

// A sanity check per file, so a truncated or redirected download never lands in
// the app. The shapes mirror what src/lib/model.ts and the screens expect.
const FILES = [
  {
    name: 'conferences.json',
    verify: (d) =>
      Array.isArray(d) && d.length >= 30 && d.every((c) => c?.id && c?.name && c?.year),
    describe: (d) => `${d.length} conferences`,
  },
  {
    name: 'stages.json',
    verify: (d) => Array.isArray(d) && d.length >= 5 && d.every((s) => s?.id),
    describe: (d) => `${d.length} stages`,
  },
  {
    name: 'changes.json',
    verify: (d) => Array.isArray(d),
    describe: (d) => `${d.length} recorded changes`,
  },
  {
    name: 'sync-status.json',
    verify: (d) => typeof d?.last_run === 'string' && Array.isArray(d?.sources),
    describe: (d) => `checked ${d.last_run}, ${d.sources.length} sources`,
  },
  {
    name: 'workshop-catalog.json',
    verify: (d) =>
      Array.isArray(d?.groups) &&
      d.groups.length >= 6 &&
      d.groups.every((g) => g?.parent && g?.year && Array.isArray(g?.items)),
    describe: (d) =>
      `${d.groups.length} groups, ${d.groups.reduce((n, g) => n + g.items.length, 0)} workshops`,
  },
];

// Fields that change on every run of the Web workflow even when no schedule
// moved. Ignoring them tells a real update apart from a timestamp bump.
const TIMESTAMPS = new Set(['checked', 'checked_at', 'last_run', 'site_checked']);
const withoutTimestamps = (value) =>
  Array.isArray(value)
    ? value.map(withoutTimestamps)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .filter(([key]) => !TIMESTAMPS.has(key))
            .map(([key, inner]) => [key, withoutTimestamps(inner)]),
        )
      : value;

const stable = (value) => JSON.stringify(withoutTimestamps(value));

const fetched = [];
for (const file of FILES) {
  const url = `${BASE}/${file.name}`;
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);

  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error(`${file.name} is not valid JSON: ${error.message}`);
  }
  if (!file.verify(data)) throw new Error(`${file.name} does not look like app data`);

  const path = join(TARGET, file.name);
  const current = await readFile(path, 'utf8').catch(() => null);
  let state = 'unchanged';
  if (current === null) state = 'new';
  else if (current.replace(/\r\n/g, '\n') !== text) {
    // Compared without CR so a Windows checkout does not look changed.
    let before;
    try {
      before = JSON.parse(current);
    } catch {
      before = null;
    }
    state = before !== null && stable(before) === stable(data) ? 'timestamps' : 'updated';
  }

  fetched.push({ ...file, path, text, data, state });
  console.log(`${file.name}: ${file.describe(data)} (${state})`);
}

if (!DRY) {
  for (const file of fetched) await writeFile(file.path, file.text);
}

const changed = fetched.filter((f) => f.state !== 'unchanged');
const substantive = fetched.filter((f) => f.state === 'updated' || f.state === 'new');
const headline = substantive.length
  ? `Updated: ${substantive.map((f) => f.name).join(', ')}`
  : changed.length
    ? 'Only source-check timestamps changed'
    : 'Already up to date';
console.log(headline);

if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = fetched.map((f) => `| ${f.name} | ${f.describe(f.data)} | ${f.state} |`).join('\n');
  await writeFile(
    process.env.GITHUB_STEP_SUMMARY,
    `### ${headline}\n\n| file | contents | state |\n| --- | --- | --- |\n${rows}\n`,
    { flag: 'a' },
  );
}
