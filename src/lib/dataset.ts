// The schedules the app shows: the bundled copy first, then whatever the site published since.
import { workshopVenues } from './catalog.ts';
import { makeEvents, type CatalogGroup, type ResearchEvent, type Stage, type Venue } from './model.ts';

export type Change = { conference_id: string; stage: string; from: string | null; to: string | null; kind: string; detected_at: string; source: string };
export type RawDataset = { conferences: Venue[]; catalog: { checked_at?: string; groups: CatalogGroup[] }; changes: Change[]; lastRun: string };
export type Dataset = { venues: Venue[]; events: ResearchEvent[]; groups: CatalogGroup[]; changes: Change[]; lastUpdated: string };

export const DATA_URL = 'https://openprojectarchive.github.io/PaperSeason-Web/data';
const FILES = { conferences: 'conferences.json', catalog: 'workshop-catalog.json', changes: 'changes.json', sync: 'sync-status.json' };

export function buildDataset(raw: RawDataset, stages: Stage[]): Dataset {
  const venues = [...raw.conferences, ...workshopVenues(raw.catalog.groups, raw.conferences, stages)];
  return { venues, events: makeEvents(venues, stages), groups: raw.catalog.groups, changes: raw.changes, lastUpdated: raw.lastRun };
}

/** A truncated, redirected or reshaped download must never replace working schedules. */
export function isDataset(value: unknown): value is RawDataset {
  const d = value as RawDataset | null;
  return !!d && Array.isArray(d.conferences) && d.conferences.length >= 30 && d.conferences.every(c => !!c?.id && !!c.name && !!c.year && Array.isArray(c.events))
    && Array.isArray(d.catalog?.groups) && d.catalog.groups.length >= 6 && d.catalog.groups.every(g => !!g?.parent && !!g.year && Array.isArray(g.items) && g.items.every(i => !!i?.id && !!i.title && !!i.url))
    && Array.isArray(d.changes) && Number.isFinite(Date.parse(d.lastRun));
}
export function isNewer(next: RawDataset, current: RawDataset): boolean { return Date.parse(next.lastRun) > Date.parse(current.lastRun); }

/** Drop the collection notes the screens never show; they are most of the download. */
export function compact(raw: RawDataset): RawDataset {
  return { ...raw, catalog: { checked_at: raw.catalog.checked_at, groups: raw.catalog.groups.map(g => ({
    parent: g.parent, year: g.year, source: g.source, status: g.status, checked_at: g.checked_at, meeting: g.meeting, over: g.over,
    guidance: g.guidance?.map(({ evidence: _e, ...d }) => d),
    items: g.items.map(i => ({ id: i.id, title: i.title, url: i.url, field: i.field, site: i.site, submission: i.submission, dates: i.dates?.map(({ evidence: _e, ...d }) => d) })),
  })) } };
}

type Fetch = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
export async function download(get: Fetch, current: RawDataset, timeout = 20000): Promise<RawDataset | null> {
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), timeout);
  const read = async (name: string) => {
    const response = await get(`${DATA_URL}/${name}`, { signal: abort.signal, headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    return response.json();
  };
  try {
    // The small status file decides whether the rest is worth downloading.
    const sync = await read(FILES.sync) as { last_run?: string };
    if (!sync?.last_run || !(Date.parse(sync.last_run) > Date.parse(current.lastRun))) return null;
    const [conferences, catalog, changes] = await Promise.all([read(FILES.conferences), read(FILES.catalog), read(FILES.changes)]);
    const raw = { conferences, catalog, changes, lastRun: sync.last_run };
    if (!isDataset(raw)) throw new Error('Unexpected schedule data');
    return compact(raw);
  } finally { clearTimeout(timer); }
}
