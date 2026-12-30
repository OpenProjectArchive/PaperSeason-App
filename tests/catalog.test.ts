import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brief, catalogShelves, defaultGroup, groupKey, soonest, workshopVenues } from '../src/lib/catalog.ts';
import { buildDataset, compact, DATA_URL, download, isDataset, type RawDataset } from '../src/lib/dataset.ts';
import { archiveMonths, eventLabel, filterEvents, makeEvents, planReminders, type CatalogGroup, type Labels, type Venue } from '../src/lib/model.ts';
import { calendarWeeks, processRecords } from '../src/lib/workspace.ts';

const labels: Labels={fields:{},stages:{paper:'Paper deadline',notification:'Decisions'}};
const stages=[{id:'paper',label:'본논문 제출',group:'제출'},{id:'notification',label:'결과 발표',group:'결과'}];
const parent: Venue={id:'iclr28',name:'ICLR',year:2028,field:'ML',location:'Seoul, Korea',source:'https://iclr.cc',events:[]};
const group: CatalogGroup={parent:'ICLR',year:2028,source:'https://iclr.cc/list',status:'synced',meeting:{date:'2028-04-20',end:'2028-04-25'},
  guidance:[{stage:'paper',on:'2028-02-01',source:'https://iclr.cc/dates'}],
  items:[{id:'x1',title:'The 2nd Workshop on Brain Models (BrainMod)',url:'https://b.org',field:'BCI',dates:[
    {stage:'paper',label:'Long papers',at:'2028-02-03T23:59:00-12:00'},{stage:'paper',label:'Short papers',on:'2028-02-10'},{stage:'conference',date:'2028-04-24',end:'2028-04-24'}]},
    {id:'x2',title:'A workshop without dates yet',url:'https://n.org'}]};
const now=Date.parse('2028-01-10T00:00:00Z');
const read=(name:string)=>JSON.parse(readFileSync(new URL(`../src/data/${name}.json`,import.meta.url),'utf8'));
const bundled=():RawDataset=>({conferences:read('conferences'),catalog:read('workshop-catalog'),changes:read('changes'),lastRun:read('sync-status').last_run});

test('listed workshops join the board, calendar, saved list and reminders',()=>{
  const venues=workshopVenues([group],[parent],stages),events=makeEvents([parent,...venues],stages);
  assert.deepEqual(venues.map(v=>v.id),['wsg-iclr-2028','ws-x1']);
  assert.equal(venues[1].name,'BrainMod');assert.equal(venues[1].location,'Seoul, Korea');
  const board=filterEvents(events,{kind:'workshop',period:'upcoming',year:'all',field:'all',query:'',type:'all'},[],labels,now);
  assert.equal(board.length,4);assert.equal(new Set(board.map(e=>e.id)).size,4);
  assert.ok(calendarWeeks(board,'2028-02','original').some(w=>w.dates.flat().some(e=>e.venue.id==='ws-x1')));
  assert.equal(filterEvents(events,{kind:'workshop',period:'upcoming',year:'all',field:'all',query:'iclr',type:'submission',savedOnly:true},['ws-x1'],labels,now).length,2);
  assert.equal(planReminders(events,['ws-x1'],1,'ko',labels,now).length,1);
  assert.equal(processRecords(venues[1],stages,false).length,3);
});
test('separate tracks stay distinguishable and the common schedule says so',()=>{
  const events=makeEvents(workshopVenues([group],[parent],stages),stages),papers=events.filter(e=>e.venue.id==='ws-x1'&&e.stage==='paper');
  assert.deepEqual(papers.map(e=>eventLabel(e,'ko',labels)),['본논문 제출 · Long papers','본논문 제출 · Short papers']);
  const common=events.find(e=>e.venue.id==='wsg-iclr-2028')!;
  assert.match(eventLabel(common,'ko',labels),/공통/);assert.match(eventLabel(common,'en',labels),/common/);
});
test('the first list shown follows open deadlines, not a fixed year',()=>{
  const old:CatalogGroup={...group,year:2027,meeting:{end:'2027-05-01'},guidance:[],items:[{id:'o',title:'Old one here',url:'https://o.org',dates:[{stage:'conference',date:'2027-04-30'}]}]};
  const awaited:CatalogGroup={parent:'SfN',year:2028,source:'https://s.org',status:'waiting',items:[]};
  assert.equal(groupKey(defaultGroup([awaited,old,group],now)!),'ICLR:2028');
  const shelves=catalogShelves([awaited,old,group],now);
  assert.deepEqual([shelves.current.length,shelves.awaited[0].parent,shelves.past[0].year],[1,'SfN',2027]);
  const venues=workshopVenues([group],[parent],stages);assert.equal(soonest(venues,makeEvents(venues,stages),now),'wsg-iclr-2028');
});
test('names match the site, including venues beyond the first eleven',()=>{
  assert.equal(brief('PBDA 2027: 2nd Pediatric Brain Data Analysis Workshop: Multimodal',2027),'PBDA');
  assert.equal(brief('4th CoRL Workshop on Learning Effective Abstractions for Planning (LEAP)',2026),'LEAP');
});
test('bundled data is complete, unique and survives compaction',()=>{
  const raw=bundled();assert.ok(isDataset(raw));
  const data=buildDataset(raw,read('stages'));
  assert.equal(new Set(data.venues.map(v=>v.id)).size,data.venues.length);assert.equal(new Set(data.events.map(e=>e.id)).size,data.events.length);
  assert.ok(data.venues.filter(v=>v.kind==='workshop').length>300);
  const small=compact(raw);assert.ok(isDataset(small));
  assert.deepEqual(buildDataset(small,read('stages')).venues.map(v=>v.id),data.venues.map(v=>v.id));
  // Android cannot read back a stored value above 2 MB.
  for(const part of [small.conferences,small.catalog,small.changes])assert.ok(Buffer.byteLength(JSON.stringify(part))<1_800_000);
});
test('newer published data replaces the bundle; same-age, broken or partial data does not',async()=>{
  const raw=bundled(),later='2099-01-01T00:00:00+00:00';
  const site=(over:Record<string,unknown>={},calls:string[]=[])=>async(url:string)=>{
    const name=url.slice(DATA_URL.length+1);calls.push(name);
    const files:Record<string,unknown>={'sync-status.json':{last_run:later},'conferences.json':raw.conferences,'workshop-catalog.json':raw.catalog,'changes.json':raw.changes,...over};
    return {ok:files[name]!==undefined,status:files[name]===undefined?404:200,json:async()=>files[name]};
  };
  assert.equal((await download(site(),raw))?.lastRun,later);
  const calls:string[]=[];assert.equal(await download(site({'sync-status.json':{last_run:raw.lastRun}},calls),raw),null);assert.deepEqual(calls,['sync-status.json']);
  await assert.rejects(download(site({'workshop-catalog.json':{groups:[]}}),raw));
  await assert.rejects(download(site({'changes.json':undefined}),raw));
});
test('past dates are split by month, newest first, without losing any',()=>{
  const data=buildDataset(bundled(),read('stages')),at=Date.parse('2026-12-30T00:00:00Z');
  const past=filterEvents(data.events,{kind:'workshop',period:'archive',year:'2026',field:'all',query:'',type:'all'},[],labels,at),months=archiveMonths(past);
  assert.equal(months.reduce((n,m)=>n+m.events.length,0),past.length);assert.ok(past.length>0);
  assert.deepEqual(months.map(m=>m.month),months.map(m=>m.month).sort().reverse());
});
test('all covers exactly the conferences and the workshops together',()=>{
  const data=buildDataset(bundled(),read('stages')),at=Date.parse('2026-12-30T00:00:00Z');
  const count=(kind:'all'|'conference'|'workshop')=>filterEvents(data.events,{kind,period:'upcoming',year:'all',field:'all',query:'',type:'all'},[],labels,at).length;
  assert.ok(count('conference')>0&&count('workshop')>0);assert.equal(count('all'),count('conference')+count('workshop'));
});
