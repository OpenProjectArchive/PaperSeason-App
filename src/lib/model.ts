export type Language = 'ko' | 'en';
export type Period = 'upcoming' | 'archive';
export type VenueKind = 'conference' | 'workshop';
/** What the screen covers; 'all' is conferences and workshops together. */
export type VenueScope = VenueKind | 'all';
export function inScope(venue: Venue, scope: VenueScope): boolean { return scope === 'all' || (venue.kind || 'conference') === scope; }
export type EventType = 'all' | 'submission' | 'review' | 'conference';
export type Publication = { state: string; audience?: string; source?: string };
export type RawDate = {
  at?: string; on?: string; date?: string; end?: string; month?: string;
  zone?: string; original?: string; source?: string; note?: string;
  conflicting_dates?: {date?: string; source?: string}[];
  previous?: string; change_kind?: string;
  needs_review?: boolean; review_reason?: string;
};
export type RawEvent = RawDate & { stage: string; label?: string; labelEn?: string; track?: string; type?: string };
export type SubmissionLink = { system?: string; kind?: string; url: string; dated?: boolean };
export type SubmissionItem = { type: string; max?: number; refs?: string; evidence?: string };
export type Submission = {
  items?: SubmissionItem[]; links?: SubmissionLink[];
  review?: string; template?: string; guide?: string; source?: string;
};
export type Venue = {
  id: string; name: string; fullName?: string; year: number; field: string;
  location: string; source: string; kind?: string; parent?: string; tags?: string[];
  events: RawEvent[]; milestones?: Partial<Record<string, RawDate>>;
  schedule?: { state?: string; stages?: Partial<Record<string, Publication>> };
  submission?: Submission;
};
// One workshop in an official accepted list, as PaperSeason-Web publishes it.
export type CatalogDate = RawDate & { stage: string; label?: string; evidence?: string };
export type CatalogItem = {
  id: string; title: string; url: string; field?: string;
  site?: string; site_status?: string; site_checked?: string;
  dates?: CatalogDate[]; submission?: Submission;
};
export type CatalogGroup = {
  parent: string; year: number; source: string; status?: string; checked_at?: string; over?: boolean;
  meeting?: { date?: string; end?: string }; guidance?: CatalogDate[]; items: CatalogItem[];
};
export type Stage = { id: string; label: string; group: string };
export type ResearchEvent = RawDate & {
  id: string; stage: string; label: string; labelEn?: string; track?: string; type: string; venue: Venue;
  publication?: Publication;
};
export type Labels = { fields: Record<string, string[]>; stages: Record<string, string> };
export type Filters = { period: Period; year: string; kind: VenueScope; field: string; query: string; type: EventType; savedOnly?: boolean; status?: string; sort?: 'deadline' | 'name' };
const committee = new Set(['peer', 'peer_end', 'meta_start', 'meta_end', 'reviewer_discussion_end']);
const submission = new Set(['profile','coauthor_profile','abstract','short_abstract','late_abstract','paper','paper_update','supplement','camera','camera_early','registration','early_registration','regular_registration','poster','slides','video','copyright','checklist','reviewer_registration','reviewer_profile','commitment']);
const dayMs = 86400000;

export function makeEvents(venues: Venue[], stages: Stage[], includeCommittee = false): ResearchEvent[] {
  const stageMap = new Map(stages.map(s => [s.id, s]));
  return venues.flatMap(venue => {
    const records = new Map<string, RawEvent>();
    for (const event of venue.events || []) if (event.stage) {
      // A workshop can have one deadline per track; a conference has one record per stage.
      let key = event.stage;
      if (venue.kind === 'workshop') for (let n = 2; records.has(key); n++) key = `${event.stage}:${n}`;
      records.set(key, event);
    }
    for (const [stage, record] of Object.entries(venue.milestones || {})) {
      if (record && !records.has(stage) && (record.at || record.date || record.on || record.month)) records.set(stage, { ...record, stage });
    }
    const events = [...records.entries()].filter(([, r]) => includeCommittee || !committee.has(r.stage) && venue.schedule?.stages?.[r.stage]?.audience !== 'committee').map(([key, raw]) => ({
      ...raw, id: `${venue.id}:${key}`, date: raw.on || raw.date,
      label: raw.label || stageMap.get(raw.stage)?.label || raw.stage,
      type: raw.type || (raw.stage === 'conference' ? 'conference' : submission.has(raw.stage) ? 'submission' : 'review'),
      venue, publication: venue.schedule?.stages?.[raw.stage], source: raw.source || venue.source
    }));
    return events.length ? events : [{ id: `${venue.id}:unannounced`, stage: 'unannounced', label: '일정 발표 대기', type: 'submission', venue, source: venue.source }];
  });
}

export function dayKey(value: Date, zone = 'Asia/Seoul'): string {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(value); }
  catch { return value.toISOString().slice(0,10); }
}
export function hasDate(event: RawDate): boolean {
  return !!((event.at && Number.isFinite(Date.parse(event.at))) || (event.date && /^\d{4}-\d{2}-\d{2}$/.test(event.date)));
}
export function isPast(event: RawDate, now = Date.now()): boolean {
  if (event.at) return Date.parse(event.at) <= now;
  return !!event.date && (event.end || event.date) < dayKey(new Date(now), event.zone || 'Asia/Seoul');
}
export function officialDay(event: RawDate): string | undefined { return event.date || event.at?.slice(0,10); }
export function eventTime(event: RawDate): number { return event.at ? Date.parse(event.at) : event.date ? Date.parse(`${event.date}T00:00:00Z`) : Infinity; }
export function daysAway(event: RawDate, now = Date.now()): number | null {
  if (!hasDate(event)) return null;
  const today = dayKey(new Date(now), event.date ? event.zone || 'Asia/Seoul' : 'Asia/Seoul');
  const target = event.date || dayKey(new Date(event.at!), 'Asia/Seoul');
  return Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / dayMs);
}
/** Finished dates by month, newest first. */
export function archiveMonths(events: ResearchEvent[]): { month: string; events: ResearchEvent[] }[] {
  const months = new Map<string, ResearchEvent[]>();
  for (const e of events) {
    const key = officialDay(e)?.slice(0, 7);
    if (key) { if (!months.has(key)) months.set(key, []); months.get(key)!.push(e); }
  }
  return [...months].sort(([a], [b]) => b.localeCompare(a)).map(([month, list]) => ({ month, events: list }));
}
export function archiveYears(events: ResearchEvent[], kind: VenueScope, now = Date.now()): string[] {
  return [...new Set(events.filter(e => inScope(e.venue, kind) && isPast(e, now)).map(e => officialDay(e)!.slice(0,4)))].sort().reverse();
}
export function filterEvents(events: ResearchEvent[], filters: Filters, saved: string[], labels: Labels, now = Date.now()): ResearchEvent[] {
  const selected = new Set(saved), query = filters.query.trim().toLocaleLowerCase();
  return events.filter(event => {
    const v = event.venue, past = isPast(event, now);
    const text = [v.name, v.fullName, v.parent, v.year, v.location, ...(v.tags || []), ...(labels.fields[v.field] || [])].filter(Boolean).join(' ').toLocaleLowerCase();
    return inScope(v, filters.kind)
      && (filters.field === 'all' || v.field === filters.field)
      && (filters.type === 'all' || event.type === filters.type)
      && (!filters.savedOnly || selected.has(v.id))
      && (!query || text.includes(query))
      && (!filters.status || filters.status === 'all' || filters.status === 'unknown' && !hasDate(event) || filters.status === 'soon' && hasDate(event) && !past && (daysAway(event,now) ?? Infinity) <= 7 || filters.status === 'upcoming' && hasDate(event) && !past || filters.status === 'changed' && !!(event.change_kind || event.venue.milestones?.[event.stage]?.change_kind))
      && (filters.period === 'archive' ? past && (filters.year === 'all' || officialDay(event)?.startsWith(filters.year)) : !past);
  }).sort((a,b) => filters.sort === 'name' ? a.venue.name.localeCompare(b.venue.name) || eventTime(a)-eventTime(b) : filters.period === 'archive' ? eventTime(b)-eventTime(a) || a.id.localeCompare(b.id) : eventTime(a)-eventTime(b) || a.id.localeCompare(b.id));
}
export function eventLabel(event: ResearchEvent, lang: Language, labels: Labels): string {
  const name = lang === 'ko' ? event.label : event.labelEn || labels.stages[event.stage] || (event.stage === 'unannounced' ? 'Dates to be announced' : 'Official milestone');
  return event.track ? `${name} · ${event.track}` : name;
}
export function formatDate(event: RawDate, lang: Language): { date: string; detail: string } {
  if (event.at && Number.isFinite(Date.parse(event.at))) {
    const clock = event.original || event.at.replace('T',' ');
    const kst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(event.at));
    return { date: event.at.slice(0,10), detail: lang === 'ko' ? `${clock}\n한국 ${kst} KST` : clock };
  }
  if (event.date) return { date: event.date, detail: event.end && event.end !== event.date ? `${lang === 'ko' ? '~ ' : 'Until '}${event.end}` : lang === 'ko' ? '시각 미공개' : 'Time not announced' };
  if (event.month) return { date: event.month, detail: lang === 'ko' ? '날짜·시각 미공개' : 'Day and time not announced' };
  return { date: lang === 'ko' ? '일정 발표 대기' : 'Dates to be announced', detail: lang === 'ko' ? '학회의 공식 안내를 확인하세요.' : 'Check the official venue notice.' };
}

// A workshop's dates arrive as the source wrote them, so `on` becomes `date`
// exactly as makeEvents does for a venue, and the list is ordered by time.
export function day(date: CatalogDate): CatalogDate { return { ...date, date: date.on || date.date }; }
export function catalogDates(item: CatalogItem): CatalogDate[] {
  return (item.dates || [])
    .map(day)
    .sort((a, b) => eventTime(a) - eventTime(b) || a.stage.localeCompare(b.stage));
}
export function nextCatalogDate(item: CatalogItem, now = Date.now()): CatalogDate | undefined {
  return catalogDates(item).find(date => hasDate(date) && !isPast(date, now));
}

const paperTypes: Record<string, [string, string]> = {
  full: ['정식 논문', 'Full paper'], short: ['짧은 논문', 'Short paper'], paper: ['논문', 'Paper'],
  extended: ['확장 초록', 'Extended abstract'], position: ['포지션 논문', 'Position paper'],
  tiny: ['타이니 논문', 'Tiny paper'], demo: ['데모', 'Demo'], abstract: ['초록', 'Abstract'],
  poster: ['포스터', 'Poster'], wip: ['진행 중 연구', 'Work in progress'],
  regular: ['일반 논문', 'Regular paper'], nonarchival: ['비수록 논문', 'Non-archival paper'],
};
export function paperTypeLabel(type: string, lang: Language): string {
  return paperTypes[type]?.[lang === 'ko' ? 0 : 1] || type;
}
// Short chips for a call for papers: how long, how it is reviewed, where it goes.
export function submissionSummary(submission: Submission | undefined, lang: Language): string[] {
  if (!submission) return [];
  const ko = lang === 'ko', summary: string[] = [];
  const sized = (submission.items || []).filter(item => typeof item.max === 'number');
  const seen = new Set<string>();
  const pages = sized.filter(item => {
    const key = `${item.type}:${item.max}`;
    return !seen.has(key) && seen.add(key);
  }).map(item => `${paperTypeLabel(item.type, lang)} ${item.max}${ko ? '쪽' : ' pp'}`);
  if (pages.length) {
    const refs = sized.find(item => item.refs)?.refs;
    const note = refs === 'excluded' ? (ko ? '참고문헌 제외' : 'references excluded')
      : refs === 'included' ? (ko ? '참고문헌 포함' : 'references included') : '';
    summary.push(note ? `${pages.join(', ')} (${note})` : pages.join(', '));
  }
  if (submission.review === 'double') summary.push(ko ? '이중 익명 심사' : 'Double-blind review');
  else if (submission.review === 'single') summary.push(ko ? '단일 익명 심사' : 'Single-blind review');
  const systems = [...new Set((submission.links || []).map(link => link.system).filter(Boolean))];
  if (systems.length) summary.push(systems.join(' · '));
  return summary;
}

export type Reminder = { id: string; title: string; body: string; date: Date; venueId: string };
export function planReminders(events: ResearchEvent[], saved: string[], days: number, lang: Language, labels: Labels, now = Date.now()): Reminder[] {
  return events.filter(e => saved.includes(e.venue.id) && e.at && /(Z|[+-]\d{2}:\d{2})$/.test(e.at) && (!e.publication || e.publication.state === 'published') && !e.conflicting_dates?.length && !e.needs_review)
    .map(e => ({ id: `paperseason:${e.id}`, title: `${e.venue.name} ${e.venue.year}`, body: `${eventLabel(e, lang, labels)} · ${lang === 'ko' ? `${days}일 전` : `${days} days before`}`, date: new Date(Date.parse(e.at!) - days*dayMs), venueId: e.venue.id }))
    .filter(r => Number.isFinite(r.date.getTime()) && r.date.getTime() > now)
    .sort((a,b) => a.date.getTime()-b.date.getTime() || a.id.localeCompare(b.id)).slice(0,60);
}

export function toCalendar(event: ResearchEvent, lang: Language, labels: Labels): string {
  if (!hasDate(event)) throw new Error('No published date');
  const escape = (value: string) => value.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
  const utc = (value: Date) => value.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z/,'Z');
  const range = event.at ? [`DTSTART:${utc(new Date(event.at))}`, `DTEND:${utc(new Date(Date.parse(event.at)+60000))}`]
    : [`DTSTART;VALUE=DATE:${event.date!.replaceAll('-','')}`, `DTEND;VALUE=DATE:${new Date(Date.parse(`${event.end || event.date}T00:00:00Z`)+dayMs).toISOString().slice(0,10).replaceAll('-','')}`];
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Paper Season//Research Calendar//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:${event.id}@paperseason.app`,`DTSTAMP:${utc(new Date())}`,...range,
    `SUMMARY:${escape(`${event.venue.name} ${event.venue.year} ${eventLabel(event, lang, labels)}`)}`,`LOCATION:${escape(event.venue.location)}`,`DESCRIPTION:${escape(formatDate(event,lang).detail)}`,`URL:${event.source || event.venue.source}`,'END:VEVENT','END:VCALENDAR'];
  const encoder = new TextEncoder();
  return lines.map(line => { let result='', row='', size=0; for (const char of line) { const n=encoder.encode(char).length; if(size+n>75){result+=row+'\r\n';row=' ';size=1;} row+=char;size+=n;} return result+row; }).join('\r\n')+'\r\n';
}
