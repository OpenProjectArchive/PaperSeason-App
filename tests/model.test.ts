import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { archiveYears, daysAway, filterEvents, formatDate, isPast, makeEvents, planReminders, toCalendar, type Venue, type Labels, type Filters } from '../src/lib/model.ts';
import { parsePreferences, serializePreferences } from '../src/lib/persistence.ts';

const labels: Labels={fields:{ML:['머신러닝','Machine learning']},stages:{paper:'Paper deadline',conference:'Conference'}};
const venue: Venue={id:'a',name:'ICML',year:2027,field:'ML',location:'Seoul, Korea',source:'https://example.com',events:[
  {stage:'paper',at:'2027-01-04T23:59:00-12:00',type:'submission'},
  {stage:'conference',date:'2027-07-01',end:'2027-07-04',type:'conference',zone:'Asia/Seoul'},
  {stage:'abstract',date:'2026-12-01',type:'submission'},
  {stage:'peer',at:'2027-01-10T00:00:00Z',type:'review'}
]};
const events=makeEvents([venue],[{id:'paper',label:'본논문 제출',group:'제출'}]);
const now=Date.parse('2027-01-02T00:00:00Z');
const filters:Filters={kind:'conference',period:'upcoming',year:'all',field:'all',query:'',type:'all'};

test('upcoming dates exclude completed events; archives use the actual event year',()=>{
  const upcoming=filterEvents(events,filters,[],labels,now);
  assert.equal(upcoming.length,2);assert.ok(upcoming.every(e=>!isPast(e,now)));
  const past=filterEvents(events,{...filters,period:'archive',year:'2026'},[],labels,now);
  assert.equal(past.length,1);assert.equal(past[0].stage,'abstract');
  assert.deepEqual(archiveYears(events,'conference',now),['2026']);
});
test('ongoing date ranges stay upcoming until the venue-local end date passes',()=>{
  const e={date:'2027-07-01',end:'2027-07-04',zone:'Asia/Seoul'};
  assert.equal(isPast(e,Date.parse('2027-07-04T14:59:00Z')),false);
  assert.equal(isPast(e,Date.parse('2027-07-04T15:00:00Z')),true);
});
test('AoE clocks retain the UTC instant, and Korean shows the next-day KST date',()=>{
  const e=events.find(e=>e.stage==='paper')!;
  assert.equal(daysAway(e,now),3);
  assert.match(formatDate(e,'ko').detail,/2027-01-05/);
  const planned=planReminders([e],['a'],1,'ko',labels,now);
  assert.equal(planned[0].date.toISOString(),'2027-01-04T11:59:00.000Z');
});
test('no clock is invented for date-only and month-only records',()=>{
  assert.match(formatDate({date:'2027-01-01'},'ko').detail,/시각 미공개/);
  assert.equal(formatDate({month:'2027-02'},'en').date,'2027-02');
  assert.equal(planReminders(events.filter(e=>!e.at),['a'],1,'ko',labels,now).length,0);
});
test('committee-only dates are excluded and missing milestone dates are added once',()=>{
  assert.ok(events.every(e=>e.stage!=='peer'));
  const result=makeEvents([{...venue,milestones:{paper:{at:'2027-01-05T00:00:00Z'},camera:{date:'2027-02-01'}}}],[]);
  assert.equal(result.filter(e=>e.stage==='paper').length,1);assert.ok(result.some(e=>e.stage==='camera'));
});
test('field, query, saved-only and venue kind filters compose',()=>{
  assert.equal(filterEvents(events,{...filters,query:'machine',savedOnly:true},['a'],labels,now).length,2);
  assert.equal(filterEvents(events,{...filters,savedOnly:true},[],labels,now).length,0);
  assert.equal(filterEvents(events,{...filters,kind:'workshop'},['a'],labels,now).length,0);
});
test('conflicting dates do not create reminders; nearest 60 are deterministic',()=>{
  const paper=events.find(e=>e.stage==='paper')!;
  assert.equal(planReminders([{...paper,conflicting_dates:[{}]}],['a'],1,'en',labels,now).length,0);
  const many=Array.from({length:75},(_,i)=>({...paper,id:`a:${i}`,at:new Date(now+(i+2)*86400000).toISOString()}));
  const planned=planReminders(many,['a'],1,'en',labels,now);
  assert.equal(planned.length,60);assert.equal(new Set(planned.map(e=>e.id)).size,60);
  assert.deepEqual(planReminders([...many].reverse(),['a'],1,'en',labels,now),planned);
});
test('ICS keeps exact clocks and all-day exclusive end dates',()=>{
  assert.match(toCalendar(events.find(e=>e.stage==='paper')!,'en',labels),/DTSTART:20270105T115900Z/);
  const calendar=toCalendar(events.find(e=>e.stage==='conference')!,'ko',labels);
  assert.match(calendar,/DTSTART;VALUE=DATE:20270701/);assert.match(calendar,/DTEND;VALUE=DATE:20270705/);
  assert.ok(calendar.endsWith('END:VCALENDAR\r\n'));
});
test('ICS escapes metadata and folds long UTF-8 lines without splitting a character',()=>{
  const e={...events[0],venue:{...venue,name:'한글;연구,일정'.repeat(20)}};
  const calendar=toCalendar(e,'ko',labels);
  for(const line of calendar.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
  assert.match(calendar,/\\;/);assert.match(calendar,/\\,/);
});
test('saved settings round-trip and remove unknown or duplicate venue IDs',()=>{
  const data={saved:['a','a','unknown'],lang:'en' as const,reminders:true,reminderDays:3 as const};
  assert.deepEqual(parsePreferences(serializePreferences(data),new Set(['a'])),{...data,saved:['a']});
  assert.throws(()=>parsePreferences('{invalid',new Set(['a'])));
  assert.throws(()=>parsePreferences('{"version":2,"saved":[]}',new Set(['a'])));
});
test('bundled original schedules normalize without duplicate IDs or committee records',()=>{
  const venues=JSON.parse(readFileSync(new URL('../src/data/conferences.json',import.meta.url),'utf8'));
  const stages=JSON.parse(readFileSync(new URL('../src/data/stages.json',import.meta.url),'utf8'));
  const normalized=makeEvents(venues,stages);
  assert.ok(normalized.length>100);assert.equal(new Set(normalized.map(e=>e.id)).size,normalized.length);
  assert.ok(normalized.every(e=>e.publication?.audience!=='committee'));
});
