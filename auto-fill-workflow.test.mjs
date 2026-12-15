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
const weekKey=ymd, formatDateShort=ymd, formatTime=t=>t;
const scheduleRoleSettings={roles:[
  {id:'server',label:'Server',group:'foh',active:true,aliases:[]},
  {id:'cook',label:'Cook',group:'boh',active:true,aliases:[]}
]};
const staffingMinimums={foh:7,boh:2};
const activeScheduleGroups=()=>[{id:'foh',name:'Server'},{id:'boh',name:'Cook'}];
${part('function findScheduleRole(', 'function jobTitleFromTypes(')}
${part('function calcHours(', 'function timeoffOccursOn(')}
${part('function getWeeklyHoursLimit(', 'function renderGroupTable(')}
const empty=()=>Array.from({length:7},()=>[]);
const employees=Array.from({length:14},(_,i)=>({
  id:'s'+String(i).padStart(2,'0'), name:'Server '+i, types:['foh'],
  role:i===0?'assistant':'employee', employmentStatus:'full_time', shifts:empty()
}));
const outside={id:'cook',name:'Cook',types:['boh'],role:'employee',employmentStatus:'full_time',shifts:empty()};
outside.shifts[0].push({start:'08:00',end:'16:00',position:'Cook',hours:7});
employees.push(outside);
const currentUser={id:'manager',companyId:'company',role:'manager'};
const weekStartDate=new Date(2026,11,21), pendingWeeks=new Map();
let autoFillInFlight=false,autoFillPreview=null;
const section={group:'foh',groups:['foh'],people:employees.filter(p=>p.types.includes('foh')).map(p=>p.id)};
const scheduleSectionFor=()=>section, isManagerOrAssistant=()=>true, confirmHiddenScheduleAction=()=>true;
const getEffectiveShifts=(person,day)=>pendingWeeks.get(weekKey(weekStartDate))?.shifts[person.id][day] || person.shifts[day];
const ensurePendingWeek=()=>{
  const draft={shifts:Object.fromEntries(employees.map(person=>[person.id,structuredClone(person.shifts)]))};
  pendingWeeks.set(weekKey(weekStartDate),draft);return draft;
};
const loadStaffingMinimums=async()=>true, persistPendingScheduleDrafts=()=>{}, renderSchedule=()=>{}, showToast=()=>{};
const output={textContent:''};
const $=id=>id==='autoFillResult'?output:null;
const document={querySelectorAll:()=>[]};
const previous={user_id:'s01',shift_date:'2026-12-14',start_time:'09:00',end_time:'17:00',position:'Server'};
const sb={
  from(table){
    let columns='',boundary=false;
    const q={select(value){columns=value;return q},eq(){return q},lt(){return q},gte(){return q},lte(){return q},
      in(){boundary=true;return q},order(){return q},range:async()=>{
        let data=[];
        if(table==='shifts' && !boundary) data=[previous];
        if(table==='profiles') data=employees.map(p=>({id:p.id,types:p.types,role:p.role,employment_status:p.employmentStatus}));
        return {data,error:null};
      }};
    return q;
  },
  rpc(){const q={order(){return q},range:async()=>({data:employees.map(p=>({user_id:p.id,desired_weekly_hours:null,preferred_times:[],hire_date:null})),error:null})};return q;}
};
${part('async function autoScheduleRows(', 'async function goWeek(')}
globalThis.run=autoFillSchedule;
globalThis.result=()=>({draft:pendingWeeks.get(weekKey(weekStartDate)),output:output.textContent,people:employees,preview:autoFillPreview});
`, sandbox);

await sandbox.run('foh');
const result = sandbox.result();
assert.ok(result.draft, result.output);
assert.match(result.output, /added 49 shift/);
assert.match(result.output, /Daily staffing minimums met/);
for (let day = 0; day < 7; day++) {
  const staffed = result.people.filter(person => person.types.includes('foh') && result.draft.shifts[person.id][day].length);
  assert.equal(staffed.length, 7);
  assert.ok(staffed.every(person => result.draft.shifts[person.id][day][0].start === '09:00'));
}
assert.equal(result.draft.shifts.s00.flat().length, 5);
assert.deepEqual(JSON.parse(JSON.stringify(result.draft.shifts.cook)), JSON.parse(JSON.stringify(result.people.find(p=>p.id==='cook').shifts)));
assert.equal(result.preview.unfilled.length, 0);

vm.runInContext(`
pendingWeeks.clear();
employees.splice(14);
for(let i=0;i<4;i++) employees.push({id:'c'+i,name:'Cook '+i,types:['boh'],role:'employee',employmentStatus:'full_time',shifts:empty()});
const other={id:'other',name:'Other',types:['house'],role:'employee',employmentStatus:'full_time',shifts:empty()};
other.shifts[0].push({start:'08:00',end:'16:00',position:'Dishwasher',hours:7});
employees.push(other);
scheduleRoleSettings.roles.push({id:'dishwasher',label:'Dishwasher',group:'house',active:true,aliases:[]});
section.groups.push('boh');
section.people=employees.filter(p=>p.id!=='other').map(p=>p.id);
const cookHistory={user_id:'c0',shift_date:'2026-12-14',start_time:'11:00',end_time:'19:00',position:'Cook'};
sb.from=table=>{
  let boundary=false;
  const q={select(){return q},eq(){return q},lt(){return q},gte(){return q},lte(){return q},
    in(){boundary=true;return q},order(){return q},range:async()=>{
      let data=[];
      if(table==='shifts' && !boundary) data=[previous,cookHistory];
      if(table==='profiles') data=employees.map(p=>({id:p.id,types:p.types,role:p.role,employment_status:p.employmentStatus}));
      return {data,error:null};
    }};
  return q;
};
`, sandbox);
await sandbox.run('foh');
const both = sandbox.result();
assert.match(both.output, /added 63 shift/);
assert.match(both.output, /Daily staffing minimums met/);
for (let day = 0; day < 7; day++) {
  const scheduled = both.people.filter(person => person.id !== 'other').flatMap(person => both.draft.shifts[person.id][day]);
  assert.equal(scheduled.filter(shift=>shift.position==='Server').length,7);
  assert.equal(scheduled.filter(shift=>shift.position==='Cook').length,2);
  assert.ok(scheduled.filter(shift=>shift.position==='Cook').every(shift=>shift.start==='11:00'));
}
assert.deepEqual(JSON.parse(JSON.stringify(both.draft.shifts.other)), JSON.parse(JSON.stringify(both.people.find(p=>p.id==='other').shifts)));

vm.runInContext(`
pendingWeeks.clear();
employees.splice(2,12);
employees.splice(3,3);
section.people=employees.filter(p=>p.id!=='other').map(p=>p.id);
`, sandbox);
await sandbox.run('foh');
const short = sandbox.result();
assert.match(short.output, /Daily staffing minimums not met/);
assert.match(short.output, /could not be filled/);
for (const person of short.people.filter(p=>p.id!=='other')) {
  const hours = short.draft.shifts[person.id].flat().reduce((sum, shift)=>sum+shift.hours,0);
  assert.ok(hours <= 40);
}

vm.runInContext(`
pendingWeeks.clear();
previous.position='Cook/Server';
requestAutoScheduleSlots=async()=>null;
`, sandbox);
await sandbox.run('foh');
const cancelled = sandbox.result();
assert.equal(cancelled.draft,undefined);
assert.match(cancelled.output,/cancelled/i);
console.log('Auto-fill workflow tests passed');
