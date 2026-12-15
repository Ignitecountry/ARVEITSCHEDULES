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
const WEEKDAY_NAMES=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const scheduleRoleSettings={roles:[
  {label:'Server',group:'foh',active:true,aliases:[]},
  {label:'Cook',group:'boh',active:true,aliases:[]}
]};
const allUnavailability={};
const formatTime=t=>t;
const formatDateShort=d=>ymd(d);
${part('function findScheduleRole(', 'function groupForPosition(')}
${part('function groupForPosition(', 'function jobTitleFromTypes(')}
${part('function calcHours(', 'function timeoffOccursOn(')}
${part('function getWeeklyHoursLimit(', 'function renderGroupTable(')}
${part('function getPublishUnavailabilityConflict(', 'function findScheduleConflicts(')}
${part('function autoShiftMinutes(', 'async function autoFillSchedule(')}
globalThis.generate=buildAutoSchedule;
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
