import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const part = (start, end) => {
  const a = html.indexOf(start), b = html.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`Missing ${start}`);
  return html.slice(a, b);
};
const sandbox = { structuredClone, console };
vm.createContext(sandbox);
vm.runInContext(`
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>\`\${d.getFullYear()}-\${pad(d.getMonth()+1)}-\${pad(d.getDate())}\`;
const parseYmd=s=>{const [a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const mondayOf=d=>addDays(new Date(d.getFullYear(),d.getMonth(),d.getDate()),-((d.getDay()+6)%7));
const WEEKDAY_NAMES=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const scheduleRoleSettings={roles:[
  {id:'server',label:'Server',group:'foh',active:true,aliases:[]},
  {id:'cook',label:'Cook',group:'boh',active:true,aliases:[]}
]};
const allUnavailability={};
const formatTime=t=>t;
const formatDateShort=d=>ymd(d);
${part('function findScheduleRole(', 'function groupForPosition(')}
${part('function groupForPosition(', 'function jobTitleFromTypes(')}
${part('function calcHours(', 'function timeoffOccursOn(')}
${part('function getWeeklyHoursLimit(', 'function renderGroupTable(')}
${part('function getPublishUnavailabilityConflict(', 'function findScheduleConflicts(')}
${part('async function latestAutoScheduleWeek(', 'function autoShiftMinutes(')}
${part('function autoShiftMinutes(', 'async function autoFillSchedule(')}
globalThis.generate=buildAutoSchedule;
globalThis.latestWeek=latestAutoScheduleWeek;
globalThis.historySlots=autoHistorySlots;
globalThis.needsReview=autoSlotNeedsReview;
globalThis.planMinimum=planAutoMinimumSlots;
globalThis.remaining=remainingAutoScheduleSlots;
globalThis.olderHistory=olderAutoMinimumHistory;
const sb={from:()=>{const q={select:()=>q,eq:()=>q,lt:()=>q,order:()=>q,
    range:async(start,end)=>({data:globalThis.historyRows.slice(start,end+1),error:null})};return q}};
`, sandbox);
const empty = () => Array.from({length:7},()=>[]);
const employee = (id, opts={}) => ({
  id, types:['foh'], employmentStatus:'full_time', desiredHours:null,
  hireDate:null, preferredTimes:[], shifts:empty(), ...opts
});
const row = (date, start='09:00', end='17:00', id='a') =>
  ({user_id:id,shift_date:date,start_time:start,end_time:end,position:'Server'});
const defaults = () => ({
  date:new Date(2026,11,21), sourceWeek:new Date(2026,11,14),
  people:[employee('a'),employee('b')], history:[], groups:['foh'], availability:{}, timeoff:[], boundary:[]
});
const run = opts => sandbox.generate(Object.assign(defaults(),opts));
const sum = result => Object.values(result.shifts).flat(2).length;
sandbox.historyRows = [
  ...Array.from({length:1000},()=>({shift_date:'2026-12-07',position:'Cook'})),
  {shift_date:'2026-11-30',position:'Server'}
];
assert.equal((await sandbox.latestWeek('company',new Date(2026,11,21),['foh'])).getDate(),30);
assert.equal(await sandbox.latestWeek('company',new Date(2026,11,21),['other']),null);
let r = run({history:[row('2026-12-14'),row('2026-12-15')],availability:{
  a:{recurring:[{weekday:1,start:'08:00',end:'12:00'}],one_off:[]}
},timeoff:[{user_id:'b',start_date:'2026-12-22',end_date:'2026-12-22'}]});
assert.equal(r.added,2);
assert.equal(r.shifts.b[0].length,1);
assert.equal(r.shifts.a[1].length,1);

const existing = empty(); existing[0].push({start:'09:00',end:'17:00',position:'Server',hours:7});
r = run({people:[employee('a',{shifts:existing}),employee('b')],history:[row('2026-12-14'),row('2026-12-15')]});
assert.equal(r.added,1);
assert.equal(sum(r),2);
assert.equal(r.shifts.a[0].length,1);

const busy = empty();
for (let d=1;d<=4;d++) busy[d].push({start:'09:00',end:'17:00',position:'Server',hours:7});
r = run({people:[employee('a',{employmentStatus:'part_time',shifts:busy})],history:[row('2026-12-14')]});
assert.equal(r.added,0);
assert.equal(r.unfilled.length,1);

r = run({people:[employee('a',{desiredHours:0}),employee('b',{desiredHours:20})],history:[row('2026-12-14')]});
assert.equal(r.shifts.b[0].length,1);
r = run({history:[row('2026-12-12','13:00','21:00','a'),row('2026-12-19','13:00','21:00','a')]});
assert.equal(r.shifts.b[5].length,1);
r = run({people:[employee('a',{hireDate:'2020-01-01'}),employee('b',{hireDate:'2024-01-01'})],
  history:[row('2026-12-12','13:00','21:00','a'),row('2026-12-19','13:00','21:00','a')]});
assert.equal(r.shifts.a[5].length,1);
r = run({people:[
  employee('a',{hireDate:'2020-01-01',preferredTimes:[{weekday:2,start:'09:00',end:'17:00'}]}),
  employee('b',{hireDate:'2024-01-01',preferredTimes:[{weekday:1,start:'08:00',end:'18:00'}]})
],history:[row('2026-12-14')]});
assert.equal(r.shifts.b[0].length,1);

r = run({people:[employee('a')],history:[row('2026-12-20','22:00','02:00')],timeoff:[
  {user_id:'a',start_date:'2026-12-28',end_date:'2026-12-28'}
]});
assert.equal(r.unfilled.length,1);
r = run({people:[employee('a')],history:[row('2026-12-20','22:00','02:00')],boundary:[
  {user_id:'a',shift_date:'2026-12-28',start_time:'01:00',end_time:'05:00'}
]});
assert.equal(r.unfilled.length,1);
r = run({people:[employee('a')],history:[row('2026-12-14','09:00','17:00')],availability:{
  a:{recurring:[],one_off:[{date:'2026-12-21',start:'08:00',end:'10:00'}]}
}});
assert.equal(r.unfilled.length,1);
assert.match(r.unfilled[0].reason,/unavailable/);
r = run({people:[employee('a')],history:[{...row('2026-12-14'),position:'Cook/Server'}]});
assert.equal(r.added,0);
assert.match(r.unfilled[0].reason,/not active in Schedule roles/);
vm.runInContext("scheduleRoleSettings.roles.push({label:'Cook/Server',group:'foh',active:true,aliases:[]})", sandbox);
r = run({people:[employee('a')],history:[{...row('2026-12-14'),position:'Cook/Server'}]});
assert.equal(r.added,1);
assert.equal(r.shifts.a[0][0].position,'Cook/Server');
r = run({people:[employee('a')],groups:['foh'],history:[
  row('2026-12-14'), {...row('2026-12-15'),position:'Cook'}
]});
assert.equal(r.added,1);
assert.equal(r.shifts.a[1].length,0);
const combined = {...row('2026-12-14'), position:'Cook/Server'};
const named = sandbox.historySlots([combined],new Date(2026,11,14),['foh'],{a:'Sam'})[0];
assert.equal(named.sourceName,'Sam');
assert.equal(named.sourceDate,'2026-12-14');
assert.equal(sandbox.historySlots([combined],new Date(2026,11,14),['foh'])[0].sourceName,'Employee name unavailable');
assert.equal(sandbox.needsReview({position:'Cook/Server'}),true);
assert.equal(sandbox.historySlots([combined],new Date(2026,11,14),['boh']).length,1);
sandbox.historyRows = [{shift_date:'2026-12-14',position:'Cook/Server'}];
assert.equal((await sandbox.latestWeek('company',new Date(2026,11,21),['boh'])).getDate(),14);
r = run({groups:['foh','boh'],people:[
  employee('a',{types:['foh','boh'],preferredTimes:[{weekday:1,position:'Cook'}]}),
  employee('b',{types:['foh','boh'],preferredTimes:[{weekday:1,position:'Server'}]})
],history:[combined],slots:[
  {day:0,start:'09:00',end:'17:00',position:'Cook'},
  {day:0,start:'09:00',end:'17:00',position:'Server'}
]});
assert.equal(r.shifts.a[0][0].position,'Cook');
assert.equal(r.shifts.b[0][0].position,'Server');
r = run({sourceWeek:null,history:[],people:[employee('a',{types:['foh','boh']})],groups:['foh','boh'],
  slots:[{day:2,start:'11:00',end:'19:00',position:'Cook'}]});
assert.equal(r.shifts.a[2][0].position,'Cook');
r = run({people:[
  employee('a',{types:['foh','boh'],preferredTimes:[{weekday:1,start:'10:00',end:'18:00',position:'Cook'}]}),
  employee('b',{types:['foh','boh'],preferredTimes:[{weekday:1,start:'08:00',end:'18:00',position:'Cook'}]})
],groups:['foh','boh'],slots:[{day:0,start:'09:00',end:'17:00',position:'Cook'}]});
assert.equal(r.shifts.b[0][0].position,'Cook');
r = run({people:[
  employee('a',{role:'assistant',hireDate:'2025-01-01',preferredTimes:[{weekday:2,start:'09:00',end:'17:00'}]}),
  employee('b',{role:'employee',hireDate:'2020-01-01',preferredTimes:[{weekday:1,start:'09:00',end:'17:00'}]})
],history:[row('2026-12-14')]});
assert.equal(r.shifts.a[0].length,1);
r = run({people:[employee('a',{role:'assistant'}),employee('b',{role:'employee'})],
  history:[row('2026-12-14')],availability:{a:{recurring:[{weekday:1,start:'08:00',end:'18:00'}],one_off:[]}}});
assert.equal(r.shifts.b[0].length,1);
const nearlyFull = empty();
for (let d=1;d<=5;d++) nearlyFull[d].push({start:'09:00',end:'17:00',position:'Server',hours:7});
r = run({people:[employee('a',{role:'assistant',shifts:nearlyFull}),employee('b',{role:'employee'})],
  history:[row('2026-12-14')]});
assert.equal(r.shifts.b[0].length,1);
const existingServer = empty(); existingServer[0].push({start:'09:00',end:'17:00',position:'Server',hours:7});
const previous = [
  row('2026-12-14','09:00','17:00'),
  {...row('2026-12-08','11:00','19:00'),position:'Cook'}
];
let plan = sandbox.planMinimum({
  date:new Date(2026,11,21), sourceWeek:new Date(2026,11,14), slots:[{day:0,start:'09:00',end:'17:00',position:'Server'}],
  history:previous, groups:['foh','boh'], minimums:{foh:7,boh:2},
  existingPeople:[employee('existing',{shifts:existingServer})]
});
assert.equal(plan.extras.filter(slot=>slot.day===0 && slot.position==='Server').length,6);
assert.equal(plan.extras.filter(slot=>slot.day===0 && slot.position==='Cook').length,2);
assert.equal(plan.extras.find(slot=>slot.day===0 && slot.position==='Cook').start,'11:00');
assert.equal(plan.missing.length,0);
assert.equal(sandbox.remaining([{day:0,start:'09:00',end:'17:00',position:'Server',minimum:true}],
  [employee('existing',{shifts:existingServer})]).length,1);
plan = sandbox.planMinimum({date:new Date(2026,11,21),sourceWeek:null,slots:[],history:[],
  groups:['boh'],minimums:{boh:2},existingPeople:[]});
assert.equal(plan.missing.length,7);
assert.equal(plan.missing[0].count,2);
sandbox.historyRows = [
  row('2026-11-17','10:00','18:00'),
  row('2026-10-19','06:00','14:00')
];
const older = await sandbox.olderHistory('company',new Date(2026,11,14),[{group:'foh',day:0}],new Date(2026,11,21));
plan = sandbox.planMinimum({date:new Date(2026,11,21),sourceWeek:new Date(2026,11,14),slots:[],
  history:[row('2026-12-15','11:00','19:00'),...older],groups:['foh'],minimums:{foh:1},existingPeople:[]});
assert.equal(plan.extras.find(slot=>slot.day===0).start,'06:00');
assert.equal(plan.extras.find(slot=>slot.day===1).start,'11:00');
const staffing = [...Array.from({length:7},(_,i)=>employee(`server-${i}`)),
  ...Array.from({length:2},(_,i)=>employee(`cook-${i}`,{types:['boh']}))];
const daily = [...Array.from({length:7},()=>({day:0,start:'09:00',end:'17:00',position:'Server',minimum:true})),
  ...Array.from({length:2},()=>({day:0,start:'11:00',end:'19:00',position:'Cook',minimum:true}))];
r = run({people:staffing,groups:['foh','boh'],minimums:{foh:7,boh:2},slots:daily});
assert.equal(r.added,9);
assert.equal(Object.values(r.shifts).filter(days=>days[0].some(shift=>shift.position==='Server')).length,7);
assert.equal(Object.values(r.shifts).filter(days=>days[0].some(shift=>shift.position==='Cook')).length,2);
const splitSlots = [
  {day:0,start:'08:00',end:'12:00',position:'Server'},
  {day:0,start:'13:00',end:'17:00',position:'Server'}
];
const splitPeople = [employee('a',{role:'assistant'}),employee('b')];
r = run({people:splitPeople,slots:splitSlots,minimums:{foh:2}});
assert.equal(r.shifts.a[0].length,2);
const afterSplit = splitPeople.map(person=>({...person,shifts:r.shifts[person.id]}));
plan = sandbox.planMinimum({date:new Date(2026,11,21),sourceWeek:new Date(2026,11,14),
  slots:[],templateSlots:splitSlots,history:[],groups:['foh'],minimums:{foh:2},existingPeople:afterSplit});
const missingMonday = plan.extras.filter(slot=>slot.day===0);
assert.equal(missingMonday.length,1);
r = run({people:afterSplit,existingPeople:afterSplit,slots:missingMonday,minimums:{foh:2}});
assert.equal(r.shifts.b[0].length,1);
const otherExisting = empty(); otherExisting[0].push({start:'09:00',end:'17:00',position:'Server',hours:7});
r = run({people:[employee('a')],existingPeople:[employee('a'),employee('outside',{types:['boh'],shifts:otherExisting})],
  history:[row('2026-12-14')]});
assert.equal(r.added,0);
r = run({people:[employee('a')],history:[row('2026-12-15','00:30','02:00')],availability:{
  a:{recurring:[{weekday:1,start:'23:00',end:'01:00'}],one_off:[]}
}});
assert.equal(r.unfilled.length,1);
r = run({date:new Date(2027,2,8),sourceWeek:new Date(2027,2,1),people:[employee('a')],
  history:[row('2027-03-07','01:30','03:30')],availability:{
    a:{recurring:[{weekday:0,start:'03:00',end:'04:00'}],one_off:[]}
  }});
assert.equal(r.unfilled.length,1);
console.log('Auto-schedule allocation tests passed');
