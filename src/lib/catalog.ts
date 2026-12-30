// Turns the workshop catalog into venues, by the same rules as workshop-venues.js
// in PaperSeason-Web, so a workshop reads the same on the site and in the app.
// The ids must match the Web ones: they are what a saved star refers to.
import { day, eventTime, hasDate, isPast, type CatalogDate, type CatalogGroup, type CatalogItem, type RawEvent, type Stage, type Venue } from './model.ts';

const CONF = 'NeurIPS|ICLR|ICML|AAAI|CVPR|ICCV|ECCV|ACL|EACL|NAACL|EMNLP|COLM|AISTATS|UAI|IJCAI|ICRA|IROS|CoRL|ICASSP|INTERSPEECH|Interspeech|MICCAI|ISBI|EMBC|BHI|COSYNE|CCN';
const NTH = '\\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth';
const HEAD = new RegExp(`^(?:the\\s+)?(?:(?:${NTH})\\s+)?(?:(?:annual|international|joint|multidisciplinary|${CONF})\\s+)*`, 'i');
const SUBMIT = new Set(['abstract', 'short_abstract', 'paper']);
const GUIDE: Record<string, [string, string]> = {
  paper: ['워크숍 논문 제출 권장일 · 공통', 'Suggested workshop submission date · common'],
  notification: ['워크숍 채택 통보 기한 · 공통', 'Workshop notification deadline · common'],
  conference: ['워크숍 개최', 'Workshop'],
};

/** The short name people use for a workshop; the full title stays available. */
export function brief(title: string, year: number): string {
  const yy = String(year).slice(2);
  const tail = new RegExp(`(?:\\s*[-–:@,]?\\s*(?:at\\s+)?(?:(?:${CONF})[- ]?)?(?:${year}|[’'‘]${yy})|\\s*(?:at\\s+)?(?:${CONF})-${yy}|-${yy})$`);
  const clean = (s: string) => s.replace(new RegExp(`^(?:${CONF})\\s+20\\d\\d\\s+`), '').replace(tail, '').trim();
  const acronymLike = (s: string) => (s.match(/[A-Z]/g) || []).length > 1;
  const t = clean(title.trim());
  const [, lead = '', rest = ''] = t.match(/^(.{2,70}?)(?::\s| [–—-] )(.+)$/) || [];
  const named = (s: string) => [...s.matchAll(/\(([^()]{2,22})\)/g)].map(m => clean(m[1])).find(x => x.length > 1 && acronymLike(x) && !/\bACL\b|workshop|edition|formerly/i.test(x));
  const plain = (s: string) => !!clean(s) && HEAD.exec(s)?.[0] === '' && !/^workshop\b/i.test(s);
  if (lead && plain(lead) && clean(lead).length <= 26) return clean(lead);
  const short = named(lead) || named(t);
  if (short) return short;
  if (/^[A-Z]\S{2,15}$/.test(rest) && acronymLike(rest)) return rest;
  const base = (lead || t).replace(HEAD, ''), before = base.match(/^((?!workshop\b)\S+(?:\s\S+){0,4}?)\s+workshop(?:$|\s+on\b)/i)?.[1];
  if (before && !/[&,]$/.test(before)) return clean(before);
  const topic = clean(base.replace(/^workshop\s+(?:on|for|of)\s+(?:the\s+)?/i, ''));
  const out = lead && topic.length < 8 ? t : topic || t;
  return out[0].toUpperCase() + out.slice(1);
}

function siteKey(url: string): string {
  try {
    const u = new URL(url), path = u.pathname.split('/').filter(Boolean), host = u.hostname.replace(/^www\./, '');
    return host === 'sites.google.com' ? [host, ...path.slice(0, 2)].join('/') : host;
  } catch { return ''; }
}

function build(base: Omit<Venue, 'events' | 'kind'>, dates: CatalogDate[], names: Record<string, string>, guide = false): Venue {
  const count: Record<string, number> = {}, milestones: NonNullable<Venue['milestones']> = {};
  for (const date of dates) count[date.stage] = (count[date.stage] || 0) + 1;
  const events = dates.map((date): RawEvent => {
    const { evidence: _evidence, label, ...rest } = date;
    if (!milestones[date.stage]) milestones[date.stage] = rest;
    const [ko, en] = (guide ? GUIDE[date.stage] : undefined) || [date.stage === 'conference' ? '워크숍 개최' : names[date.stage] || date.stage, undefined];
    return {
      ...rest, label: ko, ...(en ? { labelEn: en } : {}),
      // Several tracks keep the organisers' own wording, so each deadline stays distinguishable.
      ...(!guide && count[date.stage] > 1 && label ? { track: label } : {}),
      type: date.stage === 'conference' ? 'conference' : date.stage === 'notification' ? 'review' : 'submission',
    };
  });
  return { ...base, kind: 'workshop', events, milestones };
}

/** Every dated workshop plus each parent's common schedule, as saveable venues. */
export function workshopVenues(groups: CatalogGroup[], conferences: Venue[], stages: Stage[]): Venue[] {
  const names = Object.fromEntries(stages.map(s => [s.id, s.label])), out: Venue[] = [];
  const curated = new Set(conferences.filter(c => c.kind === 'workshop').map(c => `${c.parent}:${c.year}:${siteKey(c.source)}`));
  for (const g of groups) {
    const parent = conferences.find(c => c.kind !== 'workshop' && c.name === g.parent && c.year === g.year);
    const location = parent?.location || `${g.parent} ${g.year}`;
    if (g.guidance?.length) out.push(build({
      id: `wsg-${g.parent.toLowerCase()}-${g.year}`, name: `${g.parent} Workshops`, parent: g.parent, year: g.year, field: parent?.field || 'ML', location,
      fullName: `${g.parent} ${g.year} 워크숍 공통 일정 · 실제 마감은 워크숍마다 다를 수 있습니다. / Common dates; each workshop may set its own.`,
      source: g.guidance[0].source || g.source, tags: ['공통', 'common'],
    }, g.guidance, names, true));
    for (const item of g.items) {
      if (!item.dates?.length || curated.has(`${g.parent}:${g.year}:${siteKey(item.site || item.url)}`)) continue;
      out.push(build({
        id: venueId(item), name: brief(item.title, g.year), fullName: item.title, parent: g.parent, year: g.year,
        field: item.field || parent?.field || 'ML', location, source: item.site || item.url, tags: [], submission: item.submission,
      }, item.dates, names));
    }
  }
  return out;
}
export function venueId(item: CatalogItem): string { return `ws-${item.id}`; }

export function groupKey(g: { parent: string; year: number }): string { return `${g.parent}:${g.year}`; }
function openCount(g: CatalogGroup, now: number): number {
  return g.items.filter(i => (i.dates || []).some(d => SUBMIT.has(d.stage) && hasDate(day(d)) && !isPast(day(d), now))).length;
}
/** Over once the meeting has ended; a list that is still awaited is never past. */
function finished(g: CatalogGroup, now: number): boolean {
  if (g.status === 'waiting') return false;
  if (g.over) return true;
  const held = [...(g.guidance || []), ...g.items.flatMap(i => i.dates || [])].filter(d => d.stage === 'conference').map(day);
  if (held.length) return held.every(d => isPast(d, now));
  return g.meeting?.end ? isPast({ date: g.meeting.end }, now) : g.year < new Date(now).getUTCFullYear();
}
/** Editions to browse now, those whose list is awaited, and past ones. */
export function catalogShelves(groups: CatalogGroup[], now: number) {
  const past = groups.filter(g => finished(g, now)), live = groups.filter(g => !finished(g, now));
  const bare = (g: CatalogGroup) => !g.items.length && !g.guidance?.length;
  return { current: live.filter(g => !bare(g)), awaited: live.filter(bare), past };
}
/** Start where something can still be submitted, whatever the year. */
export function defaultGroup(groups: CatalogGroup[], now: number): CatalogGroup | undefined {
  const { current, past } = catalogShelves(groups, now);
  return [...current].sort((a, b) => openCount(b, now) - openCount(a, now) || Number(!!b.items.length) - Number(!!a.items.length))[0] || past[0] || groups[0];
}
export function soonest(venues: Venue[], events: { venue: Venue; at?: string; date?: string; end?: string }[], now: number): string {
  const ids = new Set(venues.map(v => v.id));
  let best = '', time = Infinity;
  for (const e of events) if (ids.has(e.venue.id) && hasDate(e) && !isPast(e, now) && eventTime(e) < time) { best = e.venue.id; time = eventTime(e); }
  return best || venues[0]?.id || '';
}
