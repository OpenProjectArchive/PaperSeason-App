import { dayKey, eventTime, hasDate, isPast, makeEvents, type Language, type RawDate, type ResearchEvent, type Stage, type Venue } from './model.ts';
export type Zone = 'original' | 'Asia/Seoul' | 'UTC';
export function displayDay(e: RawDate, zone: Zone): string | undefined {
  return e.date || (e.at ? zone === 'original' ? e.at.slice(0,10) : dayKey(new Date(e.at),zone) : undefined);
}
export function dateDetail(e: RawDate, lang: Language, zone: Zone): string {
  if(!e.at) return e.date ? e.end && e.end !== e.date ? `~ ${e.end}` : lang==='ko'?'시각 미공개':'Time not announced' : lang==='ko'?'공식 안내 참조':'See official notice';
  const original = e.original || e.at.replace('T',' ');
  if(zone==='original' && lang==='en') return original;
  const target=zone==='original'?'Asia/Seoul':zone;
  const converted=new Intl.DateTimeFormat(lang==='ko'?'ko-KR':'en-GB',{timeZone:target,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(e.at));
  return `${original}\n${converted} ${target==='UTC'?'UTC':'KST'}`;
}
export function processRecords(venue: Venue, stages: Stage[], includeCommittee: boolean): ResearchEvent[] {
  const excluded=new Set(['peer','peer_end','meta_start','meta_end','reviewer_discussion_end']);
  // A workshop's tracks share a stage, so its own events are the full record.
  if(venue.kind==='workshop'&&venue.id.startsWith('ws'))return makeEvents([venue],stages).sort((a,b)=>eventTime(a)-eventTime(b)||a.id.localeCompare(b.id));
  const states=venue.schedule?.stages || Object.fromEntries(Object.keys(venue.milestones || {}).map(key=>[key,{state:'published',audience:excluded.has(key)?'committee':'author'}]));
  return Object.entries(states).filter(([key,state])=>state&&(includeCommittee || state.audience!=='committee'&&!excluded.has(key))).map(([key,state])=>{
    const raw=venue.milestones?.[key] || venue.events.find(e=>e.stage===key) || {};
    return {...raw,date:raw.on||raw.date,id:`${venue.id}:${key}`,stage:key,label:stages.find(s=>s.id===key)?.label||key,type:key==='conference'?'conference':'submission',venue,publication:state,source:raw.source||state?.source||venue.source};
  }).sort((a,b)=>eventTime(a)-eventTime(b)||a.id.localeCompare(b.id));
}
export type CalendarSpan={event:ResearchEvent;start:number;end:number;lane:number};
export function calendarWeeks(events:ResearchEvent[], month:string, zone:Zone) {
  const [year,m]=month.split('-').map(Number),offset=new Date(Date.UTC(year,m-1,1)).getUTCDay();
  const count=Math.ceil((offset+new Date(Date.UTC(year,m,0)).getUTCDate())/7)*7;
  return Array.from({length:count/7},(_,week)=>{
    const days=Array.from({length:7},(_,i)=>new Date(Date.UTC(year,m-1,1-offset+week*7+i)).toISOString().slice(0,10));
    const dates=days.map(day=>events.filter(e=>e.at&&displayDay(e,zone)===day).sort((a,b)=>eventTime(a)-eventTime(b)));
    const spans:CalendarSpan[]=[],ends:number[]=[];
    for(const event of events.filter(e=>e.date&&e.date<=days[6]&&(e.end||e.date)>=days[0]).sort((a,b)=>a.date!.localeCompare(b.date!)||a.id.localeCompare(b.id))){
      const start=Math.max(0,days.findIndex(day=>day>=event.date!));
      const end=Math.min(6,days.filter(day=>day<=(event.end||event.date!)).length-1);
      let lane=ends.findIndex(last=>last<start);if(lane<0)lane=ends.length;ends[lane]=end;
      spans.push({event,start,end,lane});
    }
    return {days,dates,spans,lanes:ends.length};
  });
}
export function timelineEvents(events:ResearchEvent[], days:number, zone:Zone, now:number) {
  const today=dayKey(new Date(now),zone==='original'?'Asia/Seoul':zone),origin=Date.parse(`${today}T00:00:00Z`);
  return events.filter(e=>hasDate(e)&&!isPast(e,now)).map(event=>({event,day:displayDay(event,zone)!})).filter(item=>Date.parse(`${item.day}T00:00:00Z`)-origin<=days*86400000).sort((a,b)=>a.day.localeCompare(b.day)||eventTime(a.event)-eventTime(b.event));
}
