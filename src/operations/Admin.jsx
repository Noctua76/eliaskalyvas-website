import React,{useEffect,useRef,useState} from 'react';
import {DateTime} from 'luxon';
import {createClient} from '@supabase/supabase-js';
import {operationsConfig,request} from './config.js';
import NyraLab from './NyraLab.jsx';
import {ownerClient,createOwnerSessionController} from './owner-session.mjs';
const statuses=['new','read','replied','archived'];
export default function Admin({lang}) {
 const gr=lang==='el',client=useRef(null),session=useRef(null),authController=useRef(null),mfaInFlight=useRef(false);
 const refreshInFlight=useRef(false),deleteInFlight=useRef(false);
 const [deleteConfirmed,setDeleteConfirmed]=useState(false);
 const [stage,setStage]=useState('restoring'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[factor,setFactor]=useState(null),[qr,setQr]=useState(''),[code,setCode]=useState('');
 const [meetingView,setMeetingView]=useState('list'),[calendarMonth,setCalendarMonth]=useState(()=>DateTime.now().startOf('month')),[dateFilter,setDateFilter]=useState('');
 const [data,setData]=useState(null),[availability,setAvailability]=useState(null),[tab,setTab]=useState('messages'),[filter,setFilter]=useState('all'),[chosen,setChosen]=useState(null),[saved,setSaved]=useState(''),[calendarCheck,setCalendarCheck]=useState('');
 const configured=operationsConfig.adminApiUrl&&operationsConfig.supabaseUrl&&operationsConfig.publicKey;
 function clearPrivate(){session.current=null;setData(null);setAvailability(null);setChosen(null);setCode('');setQr('');setFactor(null);}
 useEffect(()=>{
  if(!configured)return;
  let mounted=true;
  client.current=ownerClient(createClient,operationsConfig.supabaseUrl,operationsConfig.publicKey);
  const controller=createOwnerSessionController({client:client.current,
   checkIdentity:access=>request('/admin/identity',undefined,access,operationsConfig.adminApiUrl),
   loadPrivate:async access=>{const [d,a]=await Promise.all(['data','settings'].map(path=>request('/admin/'+path,undefined,access,operationsConfig.adminApiUrl)));return {d,a};},
   onState:state=>{
    if(!mounted)return;
    if(state.clear)clearPrivate();
    if(state.session)session.current=state.session;
    if(state.payload){setData(state.payload.d);setAvailability(state.payload.a);}
    setStage(state.stage);
    if(state.stage==='ready')setError('');
    if(state.error?.message==='FORBIDDEN')setError(gr?'Ο λογαριασμός δεν έχει πρόσβαση.':'This account is not authorized.');
   },
  });
  authController.current=controller;controller.start();
  return()=>{mounted=false;controller.stop();if(authController.current===controller)authController.current=null;};
 },[configured]);
 useEffect(()=>{
  if(stage!=='mfa'||factor||mfaInFlight.current)return;
  let mounted=true;mfaInFlight.current=true;
  void act(async()=>{
   const {data,error}=await client.current.auth.mfa.listFactors();if(error)throw error;
   let selected=data.totp.find(x=>x.status==='verified');
   if(!selected){
    // Enrollment is explicit Owner action, never an effect of session restoration.
    if(mounted)setStage('enroll');return;
   }
   if(mounted)setFactor(selected.id);
  }).finally(()=>{mfaInFlight.current=false;});
  return()=>{mounted=false;};
 },[stage,factor]);
 async function token(){const {data,error}=await client.current.auth.getSession();if(error)throw error;if(!data.session)throw Object.assign(new Error('UNAUTHORIZED'),{status:401});session.current=data.session;return data.session.access_token;}
 const api=async(path,p)=>request('/admin/'+path,p,await token(),operationsConfig.adminApiUrl);
 useEffect(()=>{
  if(stage!=='ready')return;
  let active=true;
  async function refreshData(){
   if(!active||refreshInFlight.current)return;
   refreshInFlight.current=true;
   try{
    const d=await api('data');
    if(!active)return;
    setData(d);
    setChosen(current=>current?(d[tab]?.find(record=>record.id===current.id)||current):current);
   }catch(e){
    if(active&&(e.status===401||e.status===403||['session_not_found','refresh_token_not_found','refresh_token_already_used'].includes(e.code)))authController.current?.check();
   }finally{refreshInFlight.current=false;}
  }
  const onVisible=()=>{if(document.visibilityState==='visible')void refreshData();};
  const onFocus=()=>{void refreshData();};
  const interval=window.setInterval(()=>{void refreshData();},5000);
  document.addEventListener('visibilitychange',onVisible);
  window.addEventListener('focus',onFocus);
  return()=>{
   active=false;
   window.clearInterval(interval);
   document.removeEventListener('visibilitychange',onVisible);
   window.removeEventListener('focus',onFocus);
  };
 },[stage,tab]);
 async function load(){const [d,a]=await Promise.all([api('data'),api('settings')]);setData(d);setAvailability(a);}
 async function act(fn){if(busy)return;setBusy(true);setError('');setSaved('');try{await fn();}catch(e){setError(e.message==='FORBIDDEN'?(gr?'Ο λογαριασμός δεν έχει πρόσβαση.':'This account is not authorized.'):e.message==='MFA_REQUIRED'?(gr?'Απαιτείται επαλήθευση δύο παραγόντων.':'Two-factor verification is required.'):e.message==='DELIVERY_REVIEW_REQUIRED'?(gr?'Η παράδοση απαιτεί έλεγχο πριν την επανάληψη.':'Delivery must be reviewed before retrying.'):(gr?'Η ενέργεια δεν ολοκληρώθηκε. Έλεγξε τα στοιχεία και δοκίμασε ξανά.':'The action could not be completed. Check the details and try again.'));if(e.status===401||e.status===403)authController.current?.check();}finally{setBusy(false);}}
 async function checkCalendar(){setCalendarCheck('');await act(async()=>{try{await api('calendar-check');setCalendarCheck(gr?'Η σύνδεση Google Calendar λειτουργεί. Ο έλεγχος διαθέσιμων ωρών και η πρόσβαση στα events επιβεβαιώθηκαν. Η δημιουργία Meet θα επιβεβαιωθεί με δοκιμαστική συνάντηση.':'Google Calendar is connected. Busy-time lookup and event access are verified. Meet creation still needs a test meeting.');}catch(e){const messages={CALENDAR_NOT_CONFIGURED:gr?'Λείπουν οι ρυθμίσεις σύνδεσης Google.':'Google connection settings are missing.',CALENDAR_WRITE_PERMISSION_REQUIRED:gr?'Χρειάζεται άδεια διαχείρισης Google Calendar events.':'Google Calendar event management permission is required.',PROVIDER_AUTHORIZATION_FAILED:gr?'Η Google δεν δέχτηκε την εξουσιοδότηση. Απαιτείται έλεγχος της σύνδεσης.':'Google rejected the authorization. Review the connection.'};setCalendarCheck(messages[e.message]||(gr?'Ο έλεγχος απέτυχε. Κωδικός: ':'Connection check failed. Code: ')+e.message);}});}
 async function login(event){event.preventDefault();const f=new FormData(event.currentTarget);await act(async()=>{const {error}=await client.current.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(error)throw error;authController.current?.check();});}
 async function enroll(){await act(async()=>{const {data,error}=await client.current.auth.mfa.listFactors();if(error)throw error;for(const f of data.all.filter(x=>x.status==='unverified')){const {error}=await client.current.auth.mfa.unenroll({factorId:f.id});if(error)throw error;}const {data:enrolled,error:enrollError}=await client.current.auth.mfa.enroll({factorType:'totp',friendlyName:'Website owner'});if(enrollError)throw enrollError;setFactor(enrolled.id);setQr(enrolled.totp.qr_code);setStage('mfa');});}
 async function verify(event){event.preventDefault();await act(async()=>{const {error}=await client.current.auth.mfa.challengeAndVerify({factorId:factor,code});if(error)throw error;setCode('');setQr('');authController.current?.check();});}
 async function logout(){authController.current?.forget();clearPrivate();setStage('login');const {error}=await client.current.auth.signOut({scope:'local'});if(error)setError(gr?'Η τοπική σύνδεση έκλεισε· η ανάκληση στον πάροχο δεν επιβεβαιώθηκε.':'Local session closed; provider revocation could not be confirmed.');}
 const date=x=>new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short',timeZone:availability?.settings.timezone||'Europe/Athens'}).format(new Date(x));
 const statusChange=(id,status)=>act(async()=>{await api('message',{id,status});await load();setChosen(c=>({...c,status}));setSaved(gr?'Αποθηκεύτηκε.':'Saved.');});
 useEffect(()=>{setDeleteConfirmed(false);},[chosen?.id,tab]);
 async function deleteMessage(event){
  event.preventDefault();
  if(tab!=='messages'||!chosen||!deleteConfirmed||busy||deleteInFlight.current)return;
  const id=chosen.id;deleteInFlight.current=true;
  try{await act(async()=>{
   await api('message-delete',{id});
   setChosen(null);setDeleteConfirmed(false);
   setSaved(gr?'Το μήνυμα διαγράφηκε οριστικά.':'Message permanently deleted.');
   setData(await api('data'));
  });}finally{deleteInFlight.current=false;}
 }
 async function meetingChange(event,action){event.preventDefault();const starts_at=action==='reschedule'?new FormData(event.currentTarget).get('starts_at'):undefined;await act(async()=>{await api('meeting',{id:chosen.id,action,starts_at});setChosen(null);await load();setSaved(gr?'Η αλλαγή καταχωρίστηκε.':'Change saved.');});}
 function settingsValue(key,value){setAvailability(a=>({...a,settings:{...a.settings,[key]:value}}));}
 function hour(index,key,value){setAvailability(a=>({...a,hours:a.hours.map((h,i)=>i===index?{...h,[key]:value}:h)}));}
 function block(index,key,value){setAvailability(a=>({...a,blocks:a.blocks.map((h,i)=>i===index?{...h,[key]:value}:h)}));}
 const ownerZone=availability?.settings.timezone||'Europe/Athens';
 const calendarDays=[...Array(calendarMonth.weekday-1).fill(null),...Array.from({length:calendarMonth.daysInMonth},(_,i)=>calendarMonth.plus({days:i}).toISODate())];
 const names=gr?['Κυριακή','Δευτέρα','Τρίτη','Τετάρτη','Πέμπτη','Παρασκευή','Σάββατο']:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 return <>
  <p className="ops-eyebrow">ELIAS KALYVAS / PRIVATE WORKSPACE</p><h1>{gr?'Μηνύματα.':'Messages.'}<em>{gr?'Συναντήσεις.':'Meetings.'}</em></h1>
  {!configured?<section className="ops-panel"><h2>{gr?'Το Admin περιμένει σύνδεση.':'Admin is awaiting connection.'}</h2><p>{gr?'Απαιτείται το ξεχωριστό Supabase project του website και ο εξουσιοδοτημένος λογαριασμός owner.':'The separate website Supabase project and authorized owner account must be configured.'}</p></section>:['restoring','retry'].includes(stage)?<section className="ops-panel" role="status"><p>{stage==='restoring'?(gr?'Έλεγχος υπάρχουσας σύνδεσης…':'Checking existing session…'):(gr?'Η σύνδεση δεν επαληθεύτηκε προσωρινά. Η συνεδρία δεν διαγράφηκε.':'Session verification is temporarily unavailable. The session was preserved.')}</p>{stage==='retry'&&<button onClick={()=>authController.current?.check()}>{gr?'Επανέλεγχος σύνδεσης':'Check session again'}</button>}</section>:stage==='enroll'?<section className="ops-panel"><h2>{gr?'Ρύθμιση δύο παραγόντων':'Set up two-factor verification'}</h2><button disabled={busy} onClick={enroll}>{gr?'Ρύθμιση authenticator':'Set up authenticator'}</button><button onClick={logout}>{gr?'Αποσύνδεση':'Sign out'}</button></section>:stage==='login'?<form id="owner-login" name="owner-login" method="post" key="owner-login" className="ops-panel ops-login" onSubmit={login}><h2>{gr?'Σύνδεση owner':'Owner sign in'}</h2><label>Email<input id="owner-email" name="email" type="email" autoComplete="username" required/></label><label>{gr?'Κωδικός':'Password'}<input id="owner-password" name="password" type="password" autoComplete="current-password" required/></label><button type="submit" className="ops-button" disabled={busy}>{busy?'…':gr?'Σύνδεση':'Sign in'} ⟶</button><p>{gr?'Πρόσβαση μόνο για τον εξουσιοδοτημένο owner.':'Access is limited to the authorized owner.'}</p></form>:stage==='mfa'?<form key="owner-mfa" id="owner-mfa" className="ops-panel ops-login" onSubmit={verify}><h2>{gr?'Επαλήθευση δύο παραγόντων':'Two-factor verification'}</h2>{qr&&<><p>{gr?'Σάρωσε με την εφαρμογή authenticator και κράτησε ασφαλές αντίγραφο της ρύθμισης.':'Scan with your authenticator app and keep its backup securely.'}</p><img className="ops-qr" src={qr.startsWith('data:')?qr:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(qr)} alt={gr?'QR ρύθμισης authenticator':'Authenticator setup QR'}/></>}<label>{gr?'Κωδικός 6 ψηφίων':'Six-digit code'}<input value={code} onChange={e=>setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required/></label><button className="ops-button" disabled={busy}>{gr?'Επαλήθευση':'Verify'} ⟶</button><button type="button" onClick={logout}>{gr?'Αποσύνδεση':'Sign out'}</button></form>:<>
   <div className="ops-admin-bar"><nav aria-label={gr?'Διαχείριση':'Administration'}>{[['messages',gr?'Μηνύματα':'Messages'],['meetings',gr?'Συναντήσεις':'Meetings'],['availability',gr?'Διαθεσιμότητα':'Availability'],['notifications',gr?'Ειδοποιήσεις':'Notifications'],['audit',gr?'Ιστορικό':'Audit'],['nyra','Nyra Lab']].map(([key,label])=><button key={key} aria-pressed={tab===key} onClick={()=>{setTab(key);setFilter('all');setChosen(null);setDateFilter('');}}>{label}</button>)}</nav><button onClick={logout}>{gr?'Αποσύνδεση':'Sign out'}</button></div>
   <div hidden={tab!=='nyra'}><NyraLab lang={lang} token={token} onUnauthorized={()=>authController.current?.check()}/></div>
   {['messages','meetings'].includes(tab)&&<div className="ops-admin-grid"><section className="ops-panel"><label>{gr?'Κατάσταση':'Status'}<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">{gr?'Όλα':'All'}</option>{(tab==='messages'?statuses:['confirmed','cancelled']).map(s=><option key={s}>{s}</option>)}</select></label><button onClick={()=>act(load)} disabled={busy}>{gr?'Ανανέωση':'Refresh'}</button>{tab==='meetings'&&<><div className="ops-actions"><button aria-pressed={meetingView==='list'} onClick={()=>{setMeetingView('list');setDateFilter('');}}>{gr?'Λίστα':'List'}</button><button aria-pressed={meetingView==='calendar'} onClick={()=>setMeetingView('calendar')}>{gr?'Ημερολόγιο':'Calendar'}</button></div>{meetingView==='calendar'&&<><div className="ops-month"><button aria-label={gr?'Προηγούμενος μήνας':'Previous month'} onClick={()=>{setCalendarMonth(m=>m.minus({months:1}));setDateFilter('');}}>←</button><h3>{calendarMonth.setLocale(lang).toFormat('LLLL yyyy')}</h3><button aria-label={gr?'Επόμενος μήνας':'Next month'} onClick={()=>{setCalendarMonth(m=>m.plus({months:1}));setDateFilter('');}}>→</button></div><div className="ops-calendar">{calendarDays.map((day,i)=>day?<button key={day} aria-pressed={dateFilter===day} onClick={()=>setDateFilter(day)} aria-label={DateTime.fromISO(day).setLocale(lang).toLocaleString(DateTime.DATE_FULL)}>{DateTime.fromISO(day).day}<small style={{display:'block'}}>{data.meetings.filter(m=>DateTime.fromISO(m.starts_at,{zone:ownerZone}).toISODate()===day&&m.status==='confirmed').length||'·'}</small></button>:<span key={i}/>)}</div>{dateFilter&&<button onClick={()=>setDateFilter('')}>{gr?'Όλες οι ημέρες':'All days'} · {dateFilter}</button>}</>}</>}
<div className="ops-records">{data[tab].filter(x=>(filter==='all'||x.status===filter)&&(!dateFilter||DateTime.fromISO(x.starts_at,{zone:ownerZone}).toISODate()===dateFilter)).map(x=><button key={x.id} onClick={()=>setChosen(x)} aria-pressed={chosen?.id===x.id}><strong>{x.name||x.attendee_name}</strong><span>{tab==='messages'?x.intent:date(x.starts_at)}</span><small>{x.status} · {date(x.created_at)}</small></button>)}{data[tab].length===0&&<p>{gr?'Δεν υπάρχουν εγγραφές.':'No records yet.'}</p>}</div><small>{gr?'Εμφανίζονται οι 250 πιο πρόσφατες εγγραφές.':'Showing the 250 most recent records.'}</small></section><section className="ops-panel">{!chosen?<p>{gr?'Επίλεξε μια εγγραφή.':'Choose a record.'}</p>:tab==='messages'?<><h2>{chosen.name}</h2><a href={`mailto:${chosen.email}`}>{chosen.email}</a><p>{chosen.intent}</p><p className="ops-user-text">{chosen.message}</p><label>{gr?'Διαχειριστική κατάσταση':'Management status'}<select value={chosen.status} disabled={busy} onChange={e=>statusChange(chosen.id,e.target.value)}>{statuses.map(x=><option key={x}>{x}</option>)}</select></label><a className="ops-button" href={`mailto:${chosen.email}?subject=${encodeURIComponent('Re: Let’s build — '+chosen.intent)}`}>{gr?'Απάντηση μέσω email':'Reply by email'} ⟶</a><h3>{gr?'Ειδοποίηση email':'Email notification'}</h3>{data.jobs.filter(j=>j.resource_id===chosen.id).map(j=><p key={j.id}>{j.status} · {j.attempts} attempts{j.last_error?' · '+j.last_error:''}</p>)}<form key={chosen.id} className="ops-message-delete" onSubmit={deleteMessage}><p>{gr?'Η διαγραφή είναι μόνιμη και αφαιρεί τις σχετικές ειδοποιήσεις του μηνύματος. Δεν μπορεί να αναιρεθεί.':'Deletion is permanent and removes this message’s notification jobs. It cannot be undone.'}</p><label className="ops-checkbox"><input type="checkbox" checked={deleteConfirmed} disabled={busy} required onChange={e=>setDeleteConfirmed(e.target.checked)}/>{gr?'Επιβεβαιώνω τη μόνιμη διαγραφή αυτού του μηνύματος.':'I confirm permanent deletion of this message.'}</label><button type="submit" className="ops-message-delete-button" disabled={busy||!deleteConfirmed}>{gr?'Διαγραφή μηνύματος':'Delete message'}</button></form></>:<><h2>{chosen.attendee_name}</h2><a href={`mailto:${chosen.attendee_email}`}>{chosen.attendee_email}</a><p>{date(chosen.starts_at)} — {date(chosen.ends_at)}</p><p>{chosen.attendee_timezone} · {chosen.status} · sync: {chosen.sync_status}</p><p className="ops-user-text">{chosen.topic}</p>{chosen.status==='confirmed'&&chosen.meeting_url&&<a href={chosen.meeting_url} target="_blank" rel="noreferrer">{gr?'Άνοιγμα Google Meet':'Open Google Meet'} ⟶</a>}{chosen.status==='confirmed'&&<><form onSubmit={e=>meetingChange(e,'reschedule')}><label>{gr?'Νέα ώρα (UTC, ISO 8601)':'New time (UTC, ISO 8601)'}<input name="starts_at" placeholder="YYYY-MM-DDTHH:mm:00Z" required/></label><button disabled={busy}>{gr?'Μεταφορά':'Reschedule'}</button></form><form onSubmit={e=>meetingChange(e,'cancel')}><label className="ops-checkbox"><input type="checkbox" required/>{gr?'Επιβεβαιώνω την ακύρωση.':'I confirm cancellation.'}</label><button disabled={busy}>{gr?'Ακύρωση συνάντησης':'Cancel meeting'}</button></form></>}{data.jobs.filter(j=>j.resource_id===chosen.id).map(j=><p key={j.id}>{j.channel}: {j.status}{j.last_error?' · '+j.last_error:''}</p>)}</>}</section></div>}
   {tab==='availability'&&<form className="ops-panel" onSubmit={e=>{e.preventDefault();act(async()=>{await api('settings',availability);await load();setSaved(gr?'Η διαθεσιμότητα αποθηκεύτηκε.':'Availability saved.');});}}><h2>{gr?'Ρυθμίσεις διαθεσιμότητας':'Availability settings'}</h2><p>{gr?'Οι κρατήσεις ενεργοποιούνται αφού ορίσεις ώρες, τρόπο συνάντησης και σύνδεση ημερολογίου ή επιβεβαιώσεις χειροκίνητη διαχείριση.':'Enable booking after setting hours, a meeting location and calendar connection, or explicitly acknowledging manual availability management.'}</p><fieldset disabled={busy}><div className="ops-settings-grid"><label>{gr?'Ζώνη ώρας':'Timezone'}<input value={availability.settings.timezone} onChange={e=>settingsValue('timezone',e.target.value)} required/></label>{[['duration_minutes',gr?'Διάρκεια (λεπτά)':'Duration (minutes)',15,120],['buffer_minutes',gr?'Κενό μεταξύ συναντήσεων':'Buffer (minutes)',0,120],['notice_hours',gr?'Ελάχιστη προειδοποίηση (ώρες)':'Minimum notice (hours)',1,720],['horizon_days',gr?'Ορίζοντας (ημέρες)':'Booking horizon (days)',1,90]].map(([k,title,min,max])=><label key={k}>{title}<input type="number" min={min} max={max} required value={availability.settings[k]} onChange={e=>settingsValue(k,Number(e.target.value))}/></label>)}<label>{gr?'Τρόπος / τόπος συνάντησης':'Meeting location / method'}<input value={availability.settings.location} maxLength={1000} onChange={e=>settingsValue('location',e.target.value)}/></label><label>{gr?'Ημερολόγιο':'Calendar'}<select value={availability.settings.calendar_mode} onChange={e=>settingsValue('calendar_mode',e.target.value)}>{['unconfigured','google','outlook','manual'].map(m=><option key={m}>{m}</option>)}</select></label></div><label className="ops-checkbox"><input type="checkbox" checked={availability.settings.manual_acknowledged} onChange={e=>settingsValue('manual_acknowledged',e.target.checked)}/>{gr?'Επιλέγω χειροκίνητη διαχείριση και αναλαμβάνω να ενημερώνω τις δεσμευμένες ώρες. Δεν υπάρχει έλεγχος του προσωπικού μου ημερολογίου.':'I choose manual management and will keep blocked times updated. My personal calendar will not be checked.'}</label><button type="button" disabled={busy} onClick={checkCalendar}>{busy?'…':gr?'Έλεγχος σύνδεσης Google Calendar':'Check Google Calendar connection'}</button>{calendarCheck&&<p role="status">{calendarCheck}</p>}<h3>{gr?'Εβδομαδιαίο ωράριο':'Weekly hours'}</h3>{availability.hours.map((h,i)=><div className="ops-interval" key={i}><label>{gr?'Ημέρα':'Day'}<select value={h.weekday} onChange={e=>hour(i,'weekday',Number(e.target.value))}>{names.map((n,k)=><option value={k} key={k}>{n}</option>)}</select></label><label>{gr?'Από':'From'}<input type="time" value={h.starts} required onChange={e=>hour(i,'starts',e.target.value)}/></label><label>{gr?'Έως':'Until'}<input type="time" value={h.ends} required onChange={e=>hour(i,'ends',e.target.value)}/></label><button type="button" onClick={()=>setAvailability(a=>({...a,hours:a.hours.filter((_,j)=>j!==i)}))}>{gr?'Αφαίρεση':'Remove'}</button></div>)}<button type="button" onClick={()=>setAvailability(a=>({...a,hours:[...a.hours,{weekday:1,starts:'',ends:''}]}))}>{gr?'Πρόσθεσε ωράριο':'Add hours'} +</button><h3>{gr?'Μη διαθέσιμα διαστήματα (UTC)':'Blocked intervals (UTC)'}</h3>{availability.blocks.map((b,i)=><div className="ops-interval" key={i}><label>{gr?'Από (ISO 8601)':'From (ISO 8601)'}<input placeholder="YYYY-MM-DDTHH:mm:00Z" value={b.starts_at} required onChange={e=>block(i,'starts_at',e.target.value)}/></label><label>{gr?'Έως (ISO 8601)':'Until (ISO 8601)'}<input placeholder="YYYY-MM-DDTHH:mm:00Z" value={b.ends_at} required onChange={e=>block(i,'ends_at',e.target.value)}/></label><button type="button" onClick={()=>setAvailability(a=>({...a,blocks:a.blocks.filter((_,j)=>j!==i)}))}>{gr?'Αφαίρεση':'Remove'}</button></div>)}<button type="button" onClick={()=>setAvailability(a=>({...a,blocks:[...a.blocks,{starts_at:'',ends_at:''}]}))}>{gr?'Πρόσθεσε εξαίρεση':'Add blocked time'} +</button><label className="ops-checkbox"><input type="checkbox" checked={availability.settings.enabled} onChange={e=>settingsValue('enabled',e.target.checked)}/>{gr?'Ενεργοποίηση δημόσιων κρατήσεων':'Enable public bookings'}</label><button className="ops-button">{gr?'Αποθήκευση ρυθμίσεων':'Save settings'} ⟶</button></fieldset></form>}
   {tab==='notifications'&&<section className="ops-panel"><h2>{gr?'Ειδοποιήσεις και συγχρονισμός':'Notifications and sync'}</h2><p>{gr?'Η καταχώριση στη βάση είναι ανεξάρτητη από την αποστολή email. Το sent σημαίνει αποδοχή από τον provider, όχι επιβεβαιωμένη παράδοση inbox.':'Database acceptance is separate from email delivery. Sent means provider acceptance, not verified inbox delivery.'}</p><div className="ops-records">{data.jobs.filter(j=>j.status!=='sent').map(j=><article key={j.id}><strong>{j.kind} / {j.channel} — {j.status}</strong><p>{j.recipient||j.resource_id}</p><p>{j.last_error||'Pending'} · {j.attempts} attempts</p>{j.status==='failed'&&<button disabled={busy} onClick={()=>act(async()=>{await api('retry',{id:j.id});await load();})}>{gr?'Επανάληψη':'Retry'}</button>}</article>)}</div><button onClick={()=>act(load)}>{gr?'Ανανέωση':'Refresh'}</button></section>}
   {tab==='audit'&&<section className="ops-panel"><h2>{gr?'Ιστορικό ενεργειών':'Audit history'}</h2>{data.audit.map(a=><p key={a.id}>{date(a.created_at)} · {a.action} · <span className="ops-reference">{a.resource_id}</span></p>)}</section>}
  </>}
  {error&&<p className="ops-error" role="alert">{error}</p>}{saved&&<p role="status">{saved}</p>}
 </>;
}
