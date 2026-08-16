import React,{useEffect,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {
  CalendarDays,Users,Clock3,Plus,ChevronLeft,ChevronRight,LogOut,Settings,
  CheckCircle2,AlertCircle,Trash2,Menu,X,Building2,Copy,Download,KeyRound,
  UserRound,Save,Send,RefreshCw,ShieldCheck,BriefcaseBusiness,UserPlus
} from 'lucide-react';
import './styles.css';

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase=SUPABASE_URL&&SUPABASE_KEY?createClient(SUPABASE_URL,SUPABASE_KEY):null;
const today=()=>new Date().toISOString().slice(0,10);
const weekStart=(d)=>{const x=new Date(`${d}T12:00:00`);const day=x.getDay();x.setDate(x.getDate()-(day===0?6:day-1));return x.toISOString().slice(0,10)};
const addDays=(d,n)=>{const x=new Date(`${d}T12:00:00`);x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
const fmtDate=(d)=>new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric'}).format(new Date(`${d}T12:00:00`));
const hours=(a,b)=>{const [ah,am]=a.split(':').map(Number),[bh,bm]=b.split(':').map(Number);return Math.max(0,(bh*60+bm-ah*60-am)/60)};
const prettyTime=(t)=>{if(!t)return '';const [h,m]=t.slice(0,5).split(':').map(Number);return new Date(2000,0,1,h,m).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})};
const initials=(name='')=>name.split(' ').filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'EL';
const dayNames=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

function App(){
  const [session,setSession]=useState(undefined);
  const [membership,setMembership]=useState(null);
  const [company,setCompany]=useState(null);
  const [members,setMembers]=useState([]);
  const [availability,setAvailability]=useState([]);
  const [shifts,setShifts]=useState([]);
  const [weekStatus,setWeekStatus]=useState(null);
  const [week,setWeek]=useState(weekStart(today()));
  const [view,setView]=useState('schedule');
  const [mobile,setMobile]=useState(false);
  const [modal,setModal]=useState(null);
  const [toast,setToast]=useState('');
  const [loading,setLoading]=useState(false);

  useEffect(()=>{
    if(!supabase){setSession(null);return}
    supabase.auth.getSession().then(({data})=>setSession(data.session));
    const {data:sub}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));
    return()=>sub.subscription.unsubscribe();
  },[]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),3000);return()=>clearTimeout(t)}},[toast]);
  useEffect(()=>{if(session?.user)loadMembership();else {setMembership(null);setCompany(null)}},[session?.user?.id]);
  useEffect(()=>{if(membership?.company_id)loadWorkspace()},[membership?.company_id,week]);

  async function loadMembership(){
    setLoading(true);
    const {data,error}=await supabase.from('company_members').select('id,company_id,user_id,role,job_title,display_name,companies(id,name,join_code,timezone,owner_id)').eq('user_id',session.user.id).order('created_at',{ascending:true}).limit(1).maybeSingle();
    setLoading(false);
    if(error){setToast(error.message);return}
    if(data){setMembership(data);setCompany(data.companies)}else{setMembership(null);setCompany(null)}
  }

  async function loadWorkspace(){
    setLoading(true);
    const companyId=membership.company_id;
    const end=addDays(week,7);
    const [{data:m,error:me},{data:a,error:ae},{data:s,error:se},{data:w,error:we}]=await Promise.all([
      supabase.from('company_members').select('id,user_id,role,display_name,job_title,created_at').eq('company_id',companyId).order('created_at'),
      supabase.from('availability').select('*').eq('company_id',companyId),
      supabase.from('shifts').select('*').eq('company_id',companyId).gte('date',week).lt('date',end).order('date').order('start_time'),
      supabase.from('schedule_weeks').select('*').eq('company_id',companyId).eq('week_start',week).maybeSingle()
    ]);
    setLoading(false);
    const err=me||ae||se||we;if(err){setToast(err.message);return}
    setMembers(m||[]);setAvailability(a||[]);setShifts(s||[]);setWeekStatus(w||null);
  }

  async function createCompany({name,displayName,jobTitle}){
    const {data,error}=await supabase.rpc('create_company',{company_name:name,member_name:displayName,member_job_title:jobTitle||'Owner'});
    if(error){setToast(error.message);return false}
    setToast(`Company created. Join code: ${data?.join_code||''}`);await loadMembership();return true;
  }
  async function joinCompany({code,displayName,jobTitle}){
    const {data,error}=await supabase.rpc('join_company_by_code',{company_code:code.trim().toUpperCase(),member_name:displayName,member_job_title:jobTitle||'Employee'});
    if(error){setToast(error.message);return false}
    setToast(`Joined ${data?.company_name||'company'}`);await loadMembership();return true;
  }
  async function saveAvailability(rows){
    const mine=members.find(m=>m.user_id===session.user.id)||membership;
    const payload=rows.map((r,i)=>({company_id:membership.company_id,member_id:mine.id,day_of_week:i+1,is_available:r.is_available,start_time:r.is_available?r.start_time:null,end_time:r.is_available?r.end_time:null}));
    const {error}=await supabase.from('availability').upsert(payload,{onConflict:'member_id,day_of_week'});
    if(error){setToast(error.message);return}
    setToast('Availability saved');await loadWorkspace();
  }
  async function saveShift(f){
    const payload={company_id:membership.company_id,member_id:f.member_id,date:f.date,start_time:f.start_time,end_time:f.end_time,role:f.role,location:f.location||'',notes:f.notes||''};
    let error;
    if(f.id)({error}=await supabase.from('shifts').update(payload).eq('id',f.id));else({error}=await supabase.from('shifts').insert(payload));
    if(error){setToast(error.message);return}
    setToast(f.id?'Shift updated':'Shift added');setModal(null);await loadWorkspace();
  }
  async function deleteShift(id){const {error}=await supabase.from('shifts').delete().eq('id',id);if(error){setToast(error.message);return}setModal(null);setToast('Shift deleted');await loadWorkspace()}
  async function publishWeek(){
    const {error}=await supabase.from('schedule_weeks').upsert({company_id:membership.company_id,week_start:week,published:true,published_at:new Date().toISOString()},{onConflict:'company_id,week_start'});
    if(error){setToast(error.message);return}setToast('Schedule published to employees');await loadWorkspace();
  }
  async function unpublishWeek(){
    const {error}=await supabase.from('schedule_weeks').upsert({company_id:membership.company_id,week_start:week,published:false,published_at:null},{onConflict:'company_id,week_start'});
    if(error){setToast(error.message);return}setToast('Schedule returned to draft');await loadWorkspace();
  }
  async function updateCompany(name,timezone){const {error}=await supabase.from('companies').update({name,timezone}).eq('id',company.id);if(error){setToast(error.message);return}setCompany({...company,name,timezone});setToast('Company settings saved')}
  function exportCsv(){const csv='Employee,Date,Start,End,Role,Location,Hours\n'+shifts.map(s=>{const m=members.find(x=>x.id===s.member_id);return [`"${m?.display_name||''}"`,s.date,s.start_time.slice(0,5),s.end_time.slice(0,5),`"${s.role}"`,`"${s.location||''}"`,hours(s.start_time,s.end_time).toFixed(2)].join(',')}).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`${company.name.replace(/\s+/g,'-').toLowerCase()}-${week}-schedule.csv`;a.click()}

  if(session===undefined)return <LoadingScreen/>;
  if(!supabase)return <SetupMissing/>;
  if(!session)return <AuthScreen/>;
  if(loading&&!membership)return <LoadingScreen/>;
  if(!membership)return <Onboarding user={session.user} onCreate={createCompany} onJoin={joinCompany}/>;

  const isOwner=membership.role==='owner';
  const mine=members.find(m=>m.user_id===session.user.id)||membership;
  const employeeViews=[['my-schedule',CalendarDays,'My schedule'],['availability',Clock3,'Availability']];
  const ownerViews=[['schedule',CalendarDays,'Schedule'],['team',Users,'Team'],['availability',Clock3,'Availability'],['settings',Settings,'Settings']];
  const nav=isOwner?ownerViews:employeeViews;
  if(!nav.some(x=>x[0]===view))setTimeout(()=>setView(isOwner?'schedule':'my-schedule'),0);

  return <div className="app">
    <header className="top"><button className="icon mobileOnly" onClick={()=>setMobile(!mobile)}>{mobile?<X/>:<Menu/>}</button><div className="brand"><div className="logo"><CalendarDays size={19}/></div><span>Elara</span></div><div className="topRight"><span className="business"><Building2 size={16}/>{company?.name}</span><span className={`rolePill ${isOwner?'owner':''}`}>{isOwner?'Owner':'Employee'}</span><button className="avatar">{initials(mine?.display_name||session.user.email)}</button></div></header>
    <div className="body"><aside className={mobile?'side open':'side'}><nav>{nav.map(([id,I,label])=><button key={id} className={view===id?'nav active':'nav'} onClick={()=>{setView(id);setMobile(false)}}><I size={18}/>{label}</button>)}</nav><div className="sideBottom">{isOwner&&<div className="joinBox"><span>Employee join code</span><b>{company.join_code}</b><button onClick={()=>{navigator.clipboard.writeText(company.join_code);setToast('Join code copied')}}><Copy size={14}/>Copy code</button></div>}<button className="nav" onClick={()=>supabase.auth.signOut()}><LogOut size={18}/>Sign out</button></div></aside>
      <main className="main">
        {isOwner&&view==='schedule'&&<OwnerSchedule company={company} members={members.filter(m=>m.role==='employee')} availability={availability} shifts={shifts} week={week} setWeek={setWeek} setModal={setModal} publishWeek={publishWeek} unpublishWeek={unpublishWeek} published={!!weekStatus?.published} exportCsv={exportCsv}/>} 
        {isOwner&&view==='team'&&<Team company={company} members={members}/>} 
        {view==='availability'&&<AvailabilityPage isOwner={isOwner} members={members} availability={availability} mine={mine} onSave={saveAvailability}/>} 
        {isOwner&&view==='settings'&&<SettingsPage company={company} onSave={updateCompany}/>} 
        {!isOwner&&view==='my-schedule'&&<EmployeeSchedule mine={mine} shifts={shifts} week={week} setWeek={setWeek} published={!!weekStatus?.published}/>} 
      </main>
    </div>
    {modal?.type==='shift'&&<ShiftModal members={members.filter(m=>m.role==='employee')} availability={availability} initial={modal.shift||modal.prefill} onClose={()=>setModal(null)} onSave={saveShift} onDelete={deleteShift}/>} 
    {toast&&<div className="toast">{toast}</div>}
  </div>;
}

function LoadingScreen(){return <div className="centerScreen"><div className="brand big"><div className="logo"><CalendarDays/></div><span>Elara</span></div><RefreshCw className="spin"/></div>}
function SetupMissing(){return <div className="centerScreen"><div className="loginCard"><h1>Supabase connection missing</h1><p>Add <code>VITE_SUPABASE_URL</code> and either <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> or <code>VITE_SUPABASE_ANON_KEY</code> in Vercel.</p></div></div>}

function AuthScreen(){
  const [tab,setTab]=useState('signin');const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [name,setName]=useState('');const [err,setErr]=useState('');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  async function submit(e){e.preventDefault();setErr('');setMessage('');setBusy(true);if(tab==='signin'){const {error}=await supabase.auth.signInWithPassword({email,password});if(error)setErr(error.message)}else{const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:name}}});if(error)setErr(error.message);else if(!data.session)setMessage('Account created. Check your email to confirm it, then sign in.')}setBusy(false)}
  return <div className="authShell"><div className="authHero"><div className="brand big light"><div className="logo lightLogo"><CalendarDays/></div><span>Elara</span></div><h1>One place for your team to work around real availability.</h1><p>Owners build the company and schedule. Employees join with a secure company code and submit when they can work.</p><div className="heroFlow"><span><BriefcaseBusiness/>Create company</span><span><KeyRound/>Share join code</span><span><Clock3/>Collect availability</span><span><CalendarDays/>Publish schedule</span></div></div><div className="authPanel"><div className="loginCard"><div className="tabs"><button className={tab==='signin'?'active':''} onClick={()=>setTab('signin')}>Sign in</button><button className={tab==='signup'?'active':''} onClick={()=>setTab('signup')}>Create account</button></div><h2>{tab==='signin'?'Welcome back':'Create your Elara account'}</h2><p>{tab==='signin'?'Sign in to your workplace.':'Owners and employees start with the same account, then choose how to join Elara.'}</p><form onSubmit={submit}>{tab==='signup'&&<label>Full name<input value={name} onChange={e=>setName(e.target.value)} required placeholder="Jamie Smith"/></label>}<label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@company.com"/></label><label>Password<input type="password" minLength="6" value={password} onChange={e=>setPassword(e.target.value)} required placeholder="At least 6 characters"/></label>{err&&<div className="error"><AlertCircle size={16}/>{err}</div>}{message&&<div className="success"><CheckCircle2 size={16}/>{message}</div>}<button className="primary full" disabled={busy}>{busy?'Please wait…':tab==='signin'?'Sign in':'Create account'}</button></form></div></div></div>
}

function Onboarding({user,onCreate,onJoin}){
  const [choice,setChoice]=useState(null);const defaultName=user.user_metadata?.full_name||'';
  if(!choice)return <div className="onboard"><div className="onboardCard wide"><div className="brand big"><div className="logo"><CalendarDays/></div><span>Elara</span></div><h1>How will you use Elara?</h1><p>Your account can belong to a workplace as either an owner or employee.</p><div className="choiceGrid"><button onClick={()=>setChoice('owner')}><BriefcaseBusiness/><b>I'm an owner</b><span>Create a company, invite employees and build schedules.</span></button><button onClick={()=>setChoice('employee')}><UserRound/><b>I'm an employee</b><span>Join your workplace with its company code and submit availability.</span></button></div></div></div>;
  return <div className="onboard"><div className="onboardCard"><button className="backLink" onClick={()=>setChoice(null)}>← Back</button>{choice==='owner'?<CreateCompanyForm defaultName={defaultName} onSubmit={onCreate}/>:<JoinCompanyForm defaultName={defaultName} onSubmit={onJoin}/>}</div></div>
}
function CreateCompanyForm({defaultName,onSubmit}){const [name,setName]=useState('');const [displayName,setDisplayName]=useState(defaultName);const [jobTitle,setJobTitle]=useState('Owner');const [busy,setBusy]=useState(false);return <><div className="stepIcon"><Building2/></div><h1>Create your company</h1><p>Elara will automatically generate a join code for your employees.</p><div className="formStack"><label>Company name<input autoFocus value={name} onChange={e=>setName(e.target.value)} placeholder="Riverside Cafe"/></label><label>Your name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Alex Johnson"/></label><label>Your title<input value={jobTitle} onChange={e=>setJobTitle(e.target.value)} placeholder="Owner"/></label><button className="primary full" disabled={!name||!displayName||busy} onClick={async()=>{setBusy(true);await onSubmit({name,displayName,jobTitle});setBusy(false)}}>{busy?'Creating…':'Create company'}</button></div></>}
function JoinCompanyForm({defaultName,onSubmit}){const [code,setCode]=useState('');const [displayName,setDisplayName]=useState(defaultName);const [jobTitle,setJobTitle]=useState('Employee');const [busy,setBusy]=useState(false);return <><div className="stepIcon"><KeyRound/></div><h1>Join your workplace</h1><p>Ask your owner or manager for the Elara company code.</p><div className="formStack"><label>Company code<input className="codeInput" autoFocus value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="RIV-82KM"/></label><label>Your name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Jamie Smith"/></label><label>Your role / job title<input value={jobTitle} onChange={e=>setJobTitle(e.target.value)} placeholder="Barista"/></label><button className="primary full" disabled={!code||!displayName||busy} onClick={async()=>{setBusy(true);await onSubmit({code,displayName,jobTitle});setBusy(false)}}>{busy?'Joining…':'Join company'}</button></div></>}

function OwnerSchedule({company,members,availability,shifts,week,setWeek,setModal,publishWeek,unpublishWeek,published,exportCsv}){
  const days=Array.from({length:7},(_,i)=>addDays(week,i));const total=shifts.reduce((a,s)=>a+hours(s.start_time,s.end_time),0);
  return <><div className="pageHead"><div><div className="titleLine"><h1>Weekly schedule</h1><span className={published?'status published':'status draft'}>{published?'Published':'Draft'}</span></div><p>{fmtDate(week)} – {fmtDate(addDays(week,6))}</p></div><div className="actions"><button className="secondary" onClick={exportCsv}><Download size={16}/>Export</button>{published?<button className="secondary" onClick={unpublishWeek}>Return to draft</button>:<button className="primary" onClick={publishWeek}><Send size={16}/>Publish schedule</button>}</div></div><div className="metrics"><div><span>Total scheduled</span><b>{total.toFixed(1)} hrs</b></div><div><span>Employees</span><b>{members.length}</b></div><div><span>Shifts</span><b>{shifts.length}</b></div><div><span>Status</span><b className={published?'good':''}>{published?'Live':'Draft'}</b></div></div><div className="toolbar"><button className="secondary small" onClick={()=>setWeek(addDays(week,-7))}><ChevronLeft/></button><button className="secondary small" onClick={()=>setWeek(weekStart(today()))}>Today</button><button className="secondary small" onClick={()=>setWeek(addDays(week,7))}><ChevronRight/></button><span className="toolbarNote">Availability is shown inside each day cell.</span></div>{members.length===0?<EmptyState icon={Users} title="No employees yet" text={`Share company code ${company.join_code} so employees can join Elara.`}/>:<div className="scheduleWrap"><div className="scheduleGrid"><div className="corner">Team</div>{days.map(d=><div className="dayHead" key={d}><b>{new Date(`${d}T12:00:00`).toLocaleDateString('en-US',{weekday:'short'})}</b><span>{new Date(`${d}T12:00:00`).getDate()}</span></div>)}{members.map(m=><React.Fragment key={m.id}><div className="employeeCell"><div className="avatar mini">{initials(m.display_name)}</div><div><b>{m.display_name}</b><span>{m.job_title||'Employee'}</span></div></div>{days.map((d,idx)=>{const ss=shifts.filter(s=>s.member_id===m.id&&s.date===d);const av=availability.find(a=>a.member_id===m.id&&a.day_of_week===idx+1);return <div className={`shiftCell ${av&&!av.is_available?'unavailableCell':''}`} key={d} onClick={()=>ss.length?setModal({type:'shift',shift:ss[0]}):setModal({type:'shift',prefill:{member_id:m.id,date:d,role:m.job_title||'Employee'}})}>{av?<div className={`availBadge ${av.is_available?'':'off'}`}>{av.is_available?`${prettyTime(av.start_time)}–${prettyTime(av.end_time)}`:'Unavailable'}</div>:<div className="availBadge unknown">No availability</div>}{ss.map(s=><div className="shift" key={s.id}><b>{prettyTime(s.start_time)}–{prettyTime(s.end_time)}</b><span>{s.role}</span><small>{s.location}</small></div>)}{!ss.length&&<span className="addHint">+ Add shift</span>}</div>})}</React.Fragment>)}</div></div>}</>
}

function Team({company,members}){return <><div className="pageHead"><div><h1>Team</h1><p>Employees join themselves with your company code.</p></div></div><div className="inviteBanner"><div><KeyRound/><div><span>Company join code</span><strong>{company.join_code}</strong><p>Share this code only with people you want to join {company.name}.</p></div></div><button className="secondary" onClick={()=>navigator.clipboard.writeText(company.join_code)}><Copy size={16}/>Copy code</button></div><div className="teamTable"><div className="teamRow header"><span>Employee</span><span>Role</span><span>Access</span></div>{members.map(m=><div className="teamRow" key={m.id}><span className="memberName"><span className="avatar mini">{initials(m.display_name)}</span>{m.display_name}</span><span>{m.job_title||'Employee'}</span><span><span className={`rolePill ${m.role==='owner'?'owner':''}`}>{m.role}</span></span></div>)}</div></>}

function AvailabilityPage({isOwner,members,availability,mine,onSave}){
  if(isOwner)return <><div className="pageHead"><div><h1>Team availability</h1><p>Review when employees say they are available to work.</p></div></div><div className="availabilityList">{members.filter(m=>m.role==='employee').map(m=><div className="availabilityCard" key={m.id}><div className="personHead"><span className="avatar mini">{initials(m.display_name)}</span><div><b>{m.display_name}</b><small>{m.job_title||'Employee'}</small></div></div><div className="availabilityWeek">{dayNames.map((day,i)=>{const a=availability.find(x=>x.member_id===m.id&&x.day_of_week===i+1);return <div key={day}><b>{day.slice(0,3)}</b><span>{!a?'Not set':a.is_available?`${prettyTime(a.start_time)} – ${prettyTime(a.end_time)}`:'Unavailable'}</span></div>})}</div></div>)}{!members.some(m=>m.role==='employee')&&<EmptyState icon={Clock3} title="No employee availability yet" text="Employees will appear here after joining with your company code."/>}</div></>;
  return <EmployeeAvailability mine={mine} availability={availability} onSave={onSave}/>;
}
function EmployeeAvailability({mine,availability,onSave}){const makeRows=()=>dayNames.map((_,i)=>{const a=availability.find(x=>x.member_id===mine.id&&x.day_of_week===i+1);return {is_available:a?.is_available??true,start_time:a?.start_time?.slice(0,5)||'09:00',end_time:a?.end_time?.slice(0,5)||'17:00'}});const [rows,setRows]=useState(makeRows);useEffect(()=>setRows(makeRows()),[availability,mine.id]);return <><div className="pageHead"><div><h1>Your availability</h1><p>Tell your owner the recurring hours you can work each week.</p></div><button className="primary" onClick={()=>onSave(rows)}><Save size={16}/>Save availability</button></div><div className="availabilityEditor">{dayNames.map((day,i)=><div className="availabilityEditRow" key={day}><div><b>{day}</b><small>{rows[i].is_available?'Available':'Not available'}</small></div><label className="switch"><input type="checkbox" checked={rows[i].is_available} onChange={e=>setRows(rows.map((r,j)=>j===i?{...r,is_available:e.target.checked}:r))}/><span></span></label><input type="time" disabled={!rows[i].is_available} value={rows[i].start_time} onChange={e=>setRows(rows.map((r,j)=>j===i?{...r,start_time:e.target.value}:r))}/><span className="to">to</span><input type="time" disabled={!rows[i].is_available} value={rows[i].end_time} onChange={e=>setRows(rows.map((r,j)=>j===i?{...r,end_time:e.target.value}:r))}/></div>)}</div><div className="infoCallout"><ShieldCheck/><div><b>Owners can see this availability.</b><p>It helps them build schedules around your submitted hours. Updating availability does not automatically change already-published shifts.</p></div></div></>}

function EmployeeSchedule({mine,shifts,week,setWeek,published}){const myShifts=shifts.filter(s=>s.member_id===mine.id);return <><div className="pageHead"><div><div className="titleLine"><h1>My schedule</h1><span className={published?'status published':'status draft'}>{published?'Published':'Not published'}</span></div><p>{fmtDate(week)} – {fmtDate(addDays(week,6))}</p></div></div><div className="toolbar"><button className="secondary small" onClick={()=>setWeek(addDays(week,-7))}><ChevronLeft/></button><button className="secondary small" onClick={()=>setWeek(weekStart(today()))}>Today</button><button className="secondary small" onClick={()=>setWeek(addDays(week,7))}><ChevronRight/></button></div>{!published?<EmptyState icon={CalendarDays} title="Schedule isn't published yet" text="Your owner is still working on this week's schedule. Check back after they publish it."/>:myShifts.length===0?<EmptyState icon={CalendarDays} title="No shifts this week" text="You don't have any assigned shifts for this week."/>:<div className="myScheduleGrid">{myShifts.map(s=><div className="myShiftCard" key={s.id}><div className="dateBlock"><b>{new Date(`${s.date}T12:00:00`).toLocaleDateString('en-US',{weekday:'short'})}</b><span>{new Date(`${s.date}T12:00:00`).getDate()}</span></div><div><h3>{prettyTime(s.start_time)} – {prettyTime(s.end_time)}</h3><p>{s.role}{s.location?` · ${s.location}`:''}</p>{s.notes&&<small>{s.notes}</small>}</div><strong>{hours(s.start_time,s.end_time).toFixed(1)} hrs</strong></div>)}</div>}</>}

function SettingsPage({company,onSave}){const [name,setName]=useState(company.name);const [tz,setTz]=useState(company.timezone);return <><div className="pageHead"><div><h1>Settings</h1><p>Company defaults and workplace access.</p></div></div><div className="settingsGrid"><div className="settingsCard"><h2>Company profile</h2><label>Company name<input value={name} onChange={e=>setName(e.target.value)}/></label><label>Time zone<select value={tz} onChange={e=>setTz(e.target.value)}><option>America/New_York</option><option>America/Chicago</option><option>America/Denver</option><option>America/Los_Angeles</option></select></label><button className="primary" onClick={()=>onSave(name,tz)}>Save changes</button></div><div className="settingsCard"><h2>Employee access</h2><p>Employees use this key after creating an Elara account.</p><div className="largeCode">{company.join_code}</div><button className="secondary" onClick={()=>navigator.clipboard.writeText(company.join_code)}><Copy size={16}/>Copy employee join code</button></div></div></>}

function ShiftModal({members,availability,initial,onClose,onSave,onDelete}){const x=initial||{};const [f,setF]=useState({id:x.id,member_id:x.member_id||members[0]?.id||'',date:x.date||today(),start_time:x.start_time?.slice(0,5)||'09:00',end_time:x.end_time?.slice(0,5)||'17:00',role:x.role||members.find(m=>m.id===x.member_id)?.job_title||'Employee',location:x.location||'',notes:x.notes||''});const member=members.find(m=>m.id===f.member_id);const dow=((new Date(`${f.date}T12:00:00`).getDay()+6)%7)+1;const av=availability.find(a=>a.member_id===f.member_id&&a.day_of_week===dow);const outside=av?.is_available&&(f.start_time<av.start_time.slice(0,5)||f.end_time>av.end_time.slice(0,5));return <div className="overlay"><div className="modal"><div className="modalHead"><div><h2>{f.id?'Edit shift':'Add shift'}</h2>{member&&<small>{member.display_name}</small>}</div><button className="icon" onClick={onClose}><X/></button></div><label>Employee<select value={f.member_id} onChange={e=>{const m=members.find(x=>x.id===e.target.value);setF({...f,member_id:e.target.value,role:m?.job_title||f.role})}}>{members.map(m=><option value={m.id} key={m.id}>{m.display_name}</option>)}</select></label><div className="two"><label>Date<input type="date" value={f.date} onChange={e=>setF({...f,date:e.target.value})}/></label><label>Role<input value={f.role} onChange={e=>setF({...f,role:e.target.value})}/></label></div><div className="two"><label>Start<input type="time" value={f.start_time} onChange={e=>setF({...f,start_time:e.target.value})}/></label><label>End<input type="time" value={f.end_time} onChange={e=>setF({...f,end_time:e.target.value})}/></label></div>{av&&<div className={`availabilityNotice ${!av.is_available||outside?'warn':''}`}><Clock3 size={16}/>{!av.is_available?'Employee marked this day unavailable.':`Availability: ${prettyTime(av.start_time)} – ${prettyTime(av.end_time)}${outside?' · This shift is outside availability.':''}`}</div>}<label>Location<input value={f.location} onChange={e=>setF({...f,location:e.target.value})} placeholder="Main location"/></label><label>Notes<input value={f.notes} onChange={e=>setF({...f,notes:e.target.value})} placeholder="Optional shift note"/></label><div className="modalActions">{f.id&&<button className="danger" onClick={()=>onDelete(f.id)}><Trash2 size={16}/>Delete</button>}<span></span><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!f.member_id||!f.date||!f.start_time||!f.end_time||f.end_time<=f.start_time} onClick={()=>onSave(f)}><CheckCircle2 size={16}/>Save shift</button></div></div></div>}

function EmptyState({icon:Icon,title,text}){return <div className="emptyState"><div><Icon/></div><h3>{title}</h3><p>{text}</p></div>}

createRoot(document.getElementById('root')).render(<App/>);
