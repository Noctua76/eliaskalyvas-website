import React, { useEffect, useRef, useState } from 'react';
import { operationsConfig } from './config.js';
import './nyra-lab.css';
import NyraFinalPublication from './NyraFinalPublication.jsx';
import NyraPresentation from './NyraPresentation.jsx';
import { callAdmittedStep } from './nyra-workflow.mjs';
import { topicPreviewImage } from '../../supabase/functions/nyra-api/lib/image-search.mjs';
import {readerSelectable} from '../../supabase/functions/nyra-api/lib/reader-eligibility.mjs';
const MODELS=['gpt-6.1-sol','gpt-6-astra','gpt-6-luna'];
const names={'gpt-6.1-sol':'GPT-6.1 Sol','gpt-6-astra':'GPT-6 Astra','gpt-6-luna':'GPT-6 Luna'};
const usd=n=>'$'+Number(n||0).toFixed(4);
function sourceLink(source, label) {
  return <a href={source.url} target="_blank" rel="noopener noreferrer">{label || source.title || source.url}</a>;
}
// Render provider citations as React text and safe links, never as HTML/Markdown.
export function ResearchText({ text, annotations }) {
  const parts = []; let offset = 0;
  const spans = [...(annotations || [])].filter(a => a.url && Number.isInteger(a.start_index) && Number.isInteger(a.end_index)).sort((a, b) => a.start_index - b.start_index);
  for (const a of spans) {
    if (a.start_index < offset || a.end_index <= a.start_index || a.end_index > text.length) continue;
    parts.push(text.slice(offset, a.start_index));
    parts.push(<React.Fragment key={a.start_index}>{sourceLink(a, '[' + (a.title || 'source') + ']')}</React.Fragment>);
    offset = a.end_index;
  }
  parts.push(text.slice(offset));
  return <div className="nyra-research-text">{parts}</div>;
}
// Presentation of server-validated candidates only; never fetches or starts work.
function TopicImagePreview({ image, gr, onLookup }) {
  const [file,setFile]=useState(''),[manualImage,setManualImage]=useState(null);
  const [failedSrc,setFailedSrc]=useState(null),[loading,setLoading]=useState(false),[lookupFailed,setLookupFailed]=useState(false);
  const preview=manualImage||image;
  async function lookup(event) {
    event.preventDefault();
    setLoading(true);
    setLookupFailed(false);
    try {
      const next=topicPreviewImage(await onLookup(file.trim()));
      if (!next) throw Error('IMAGE_UNAVAILABLE');
      setFailedSrc(null);
      setManualImage(next);
    } catch { setLookupFailed(true); }
    finally { setLoading(false); }
  }
  if (!preview || preview.src===failedSrc) return <>
    <p className="nyra-meta">{gr?'Δεν βρέθηκε κατάλληλη εικόνα.':'No suitable image was found.'}</p>
    {onLookup&&<details>
      <summary>{gr?'Προεπισκόπηση από Wikimedia Commons':'Preview from Wikimedia Commons'}</summary>
      <form onSubmit={lookup}>
        <label>{gr?'Σύνδεσμος σελίδας αρχείου':'File page URL'}<input type="url" maxLength={2000} value={file} onChange={event=>setFile(event.target.value)} required /></label>
        <button type="submit" disabled={loading}>{loading?(gr?'Φόρτωση…':'Loading…'):(gr?'Εμφάνιση εικόνας':'Show image')}</button>
      </form>
      {lookupFailed&&<p role="status">{gr?'Η εικόνα δεν είναι διαθέσιμη. Έλεγξε τον σύνδεσμο προς τη σελίδα αρχείου του Wikimedia Commons.':'Image unavailable. Check the link to the Wikimedia Commons file page.'}</p>}
    </details>}
  </>;
  return <figure className="nyra-topic-image">
    <img src={preview.src} alt={preview.alt} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailedSrc(preview.src)} />
    <figcaption>{sourceLink({url:preview.source_url},gr?'Πηγή εικόνας':'Image source')}</figcaption>
  </figure>;
}

export function TopicProposalResults({proposals,gr,busy,onSelect,images,onImageLookup}) {
  const storedTopics=Array.isArray(proposals.topics)?proposals.topics:[];
  const readerGuard=true;
  const retained=storedTopics.map((topic,index)=>({topic,index})).filter(({topic})=>!readerGuard||readerSelectable(topic,proposals.sources));
  const topics=retained.map(v=>v.topic);
  const r=proposals.recommendation;
  const recommendedIndex=Number.isInteger(r?.topic_index)?retained.findIndex(v=>v.index===r.topic_index):-1;
  const recommendation=recommendedIndex>=0&&typeof r.reason==='string'&&r.reason.trim()?{...r,topic_index:recommendedIndex}:null;
  // Historical/inconsistent records must never be displayed as fully prioritized.
  const currentPolicy=['nyra-discovery-0.2','nyra-discovery-0.3','nyra-discovery-0.4'].includes(proposals.discovery_policy);
  const empty=currentPolicy&&proposals.status==='empty'&&!topics.length&&!recommendation&&typeof proposals.no_topics_reason==='string'&&proposals.no_topics_reason.trim();
  const state=empty?'empty':!topics.length?'failed':proposals.status==='complete'&&topics.length===storedTopics.length&&(currentPolicy?topics.length<=3:topics.length===3)&&recommendation?'complete':'partial';
  const selectable=state==='complete'||state==='partial';
  return <section className="ops-panel" data-proposal-status={state}>
    <h3>{gr?'Προτεινόμενα θέματα':'Proposed topics'}</h3>
    <p role="status">{state==='empty'
      ?(gr?'Δεν εντοπίστηκαν κατάλληλα θέματα για συντακτική ανάπτυξη.':'No suitable developments were found for editorial coverage.')
      :state==='complete'
      ?(currentPolicy?(gr?`Συντακτική επιλογή: ${topics.length} αξιόλογα θέματα και διαθέσιμη σύσταση.`:`Editorial shortlist: ${topics.length} worthwhile topics and a recommendation.`):(gr?'Ολοκληρωμένο αποτέλεσμα: τρεις έγκυρες προτάσεις και διαθέσιμη συντακτική σύσταση.':'Complete result: three valid proposals and an editorial recommendation.'))
      :state==='partial'
      ?(currentPolicy?(gr?`Μερικό αποτέλεσμα: ${topics.length} διαθέσιμα θέματα· υπάρχουν απορρίψεις ή εκκρεμεί αξιόπιστη σύσταση.`:`Partial result: ${topics.length} retained topics; some candidates were rejected or a reliable recommendation is missing.`):(gr?`Μερικό αποτέλεσμα: ${topics.length} από τις 3 έγκυρες προτάσεις.`:`Partial result: ${topics.length} of 3 valid proposals.`))
      :(gr?'Αποτυχία αναζήτησης: καμία έγκυρη πρόταση. Δεν υπάρχει διαθέσιμο θέμα για επιλογή.':'Discovery failed: no valid proposals. No topic is available for selection.')}</p>
    {state==='empty'&&<p>{proposals.no_topics_reason}</p>}
    {readerGuard&&topics.length<storedTopics.length&&<p role="status">{gr?'Θέματα χωρίς επαρκή τεκμηρίωση πρακτικού αντίκτυπου, με αντιφατική υπόσχεση ή με αρνητική αξιολόγηση θεματικής καταλληλότητας αποκλείστηκαν από επιλογή και σύσταση.':'Topics with insufficient reader-impact evidence, contradictory promises or a negative editorial-fit assessment were excluded from selection and recommendation.'}</p>}
    {currentPolicy&&selectable&&<p>{gr?'Επιλέγονται έως τρία ουσιαστικά θέματα· δεν συμπληρώνεται υποχρεωτικά τριάδα.':'Up to three substantive developments are selected; there is no quota to fill.'}</p>}
    {selectable&&<p className="nyra-meta">{gr?'Διάβασε τι αλλάζει για τον αναγνώστη πριν επιλέξεις. Το άνοιγμα της προεπισκόπησης δεν ξεκινά συγγραφή ή χρεώσιμη αναζήτηση.':'Read what changes for the reader before choosing. Opening a preview does not start writing or a paid search.'}</p>}
    {!currentPolicy&&state==='partial'&&topics.length<3&&<p>{gr?`Λείπουν ${3-topics.length} έγκυρες προτάσεις από το ζητούμενο σύνολο των τριών.`:`${3-topics.length} valid proposals are missing from the requested set of three.`}</p>}
    {selectable&&!recommendation&&<p role="status">{gr?'Δεν υπάρχει αξιόπιστη συντακτική σύσταση. Τα διαθέσιμα θέματα δεν έχουν προτεραιοποιηθεί.':'No reliable editorial recommendation is available. The retained topics have not been ranked.'}</p>}
    {selectable&&recommendation&&<p><strong>{gr?'Συντακτική πρόταση: ':'Editorial recommendation: '}{topics[recommendation.topic_index].title}</strong> — {recommendation.reason}</p>}
    {proposals.created_at&&<p>{gr?'Έρευνα: ':'Researched: '}{new Date(proposals.created_at).toLocaleString()}</p>}
    {selectable&&<div className="nyra-topic-grid">{topics.map((t,i)=>{
      const originalIndex=retained[i].index,preview=topicPreviewImage(images?.[originalIndex]);
      return <article key={i}>
        <p className="ops-eyebrow">{t.sector} · {t.event_date}</p>
        <h3>{t.title}</h3>
        {images===null ? <p className="nyra-meta">{gr?'Φόρτωση εικόνας…':'Loading image…'}</p>
          : <TopicImagePreview key={preview?.src} image={preview} gr={gr} onLookup={onImageLookup?file=>onImageLookup(originalIndex,file):undefined} />}
        <details className="nyra-topic-preview" open>
          <summary>{gr?'Προεπισκόπηση θέματος':'Topic preview'}</summary>
          <section data-preview-field="reader-impact">
            <h4>{gr?'Τι σημαίνει για τον αναγνώστη':'What it means for the reader'}</h4>
            {t.impact_status&&<p className="nyra-meta">{t.impact_status==='current'?(gr?'Τρέχουσα επίδραση':'Current impact'):t.impact_status==='scheduled'?(gr?'Προγραμματισμένη μελλοντική επίδραση':'Scheduled future impact'):t.impact_status==='conditional'?(gr?'Μελλοντική επίδραση / υπό προϋποθέσεις':'Future / conditional impact'):(gr?'Υπό παρακολούθηση':'Under monitoring')}</p>}
            <p>{t.reader_importance||(gr?'Δεν έχει αποθηκευτεί πρακτικός αντίκτυπος για αυτή την πρόταση.':'No reader impact was saved for this proposal.')}</p>
          </section>
          {t.why_significant&&<section data-preview-field="editorial-relevance">
            <h4>{gr?'Γιατί αξίζει την προσοχή σου':'Why it deserves your attention'}</h4>
            <p>{t.why_significant}</p>
          </section>}
          <section data-preview-field="opening">
            <h4>{gr?'Προτεινόμενο άνοιγμα':'Proposed opening'}</h4>
            <p>{t.proposed_opening||(gr?'Δεν έχει αποθηκευτεί προτεινόμενο άνοιγμα σε αυτή την παλαιότερη πρόταση. Δεν δημιουργείται νέο κείμενο κατά την προεπισκόπηση.':'No proposed opening was saved in this older proposal. Previewing does not generate new text.')}</p>
          </section>
          <section data-preview-field="event">
            <h4>{gr?'Τι συνέβη και γιατί τώρα':'What happened and why now'}</h4>
            <p>{t.what_happened}</p>
            <p>{t.why_now}</p>
            {t.event_date&&<p className="nyra-meta">{gr?'Ημερομηνία εξέλιξης: ':'Event date: '}{t.event_date}</p>}
            {t.publication_date&&<p className="nyra-meta">{gr?'Ημερομηνία πηγής: ':'Source publication date: '}{t.publication_date}</p>}
            <ul aria-label={gr?'Βασικές πηγές':'Key sources'}>{t.source_urls.map(url=><li key={url}>{sourceLink({url})}</li>)}</ul>
          </section>
          <details className="nyra-topic-reasoning">
            <summary>{gr?'Συντακτικό σκεπτικό':'Editorial rationale'}</summary>
            {t.alternative_title&&<p><strong>{gr?'Εναλλακτικός τίτλος: ':'Alternative headline: '}</strong>{t.alternative_title}</p>}
            {t.headline_rationale&&<p><strong>{gr?'Αξία τίτλου: ':'Headline value: '}</strong>{t.headline_rationale}</p>}
            {t.who_affected&&<p><strong>{gr?'Ποιους αφορά: ':'Who is affected: '}</strong>{t.who_affected}</p>}
            {t.ongoing_relevance&&<p>{t.ongoing_relevance}</p>}
            <p>{t.central_question}</p>
            <p><strong>{gr?'Προσωρινή θέση: ':'Provisional thesis: '}</strong>{t.provisional_thesis}</p>
            <p><strong>{gr?'Οπτική: ':'Angle: '}</strong>{t.original_angle}</p>
            <p><strong>{gr?'Αντίλογος: ':'Counterargument: '}</strong>{t.counterargument}</p>
          </details>
          <p>{t.format==='essay'?'Signal Essay · 1.200–1.800':'Signal · 500–800'}</p>
          <button disabled={busy} onClick={()=>onSelect(originalIndex)}>{gr?'Εγκρίνω το θέμα — έναρξη συγγραφής με τις επιλεγμένες ρυθμίσεις':'Approve topic — start writing with selected settings'}</button>
        </details>
      </article>;
    })}</div>}
    {topics.length<storedTopics.length&&<details className="nyra-topic-excluded"><summary>{gr?'Μη επιλέξιμες αποθηκευμένες προτάσεις':'Ineligible saved proposals'}</summary><p>{gr?'Το ιστορικό παραμένει ανέπαφο. Δεν γίνεται αυτόματη παραγωγή τεκμηρίωσης ή χρεώσιμη επανάληψη.':'History is unchanged. No automatic evidence generation or paid retry is performed.'}</p><ul>{storedTopics.map((t,i)=>!retained.some(v=>v.index===i)&&<li key={i}><strong>{t.title}</strong>{!t.proposed_opening&&<p>{gr?'Δεν έχει αποθηκευτεί προτεινόμενο άνοιγμα.':'No proposed opening was saved.'}</p>}</li>)}</ul></details>}
    {proposals.rejected?.length>0&&<details><summary>{gr?'Προτάσεις που απορρίφθηκαν':'Rejected candidates'}</summary><ul>{proposals.rejected.map(r=><li key={r.input_index}>{r.title||`${gr?'Πρόταση':'Candidate'} ${r.input_index+1}`} · {r.reason}{r.issues?.length>0&&<ul>{r.issues.map((v,i)=><li key={i}>{v.field} · {v.code}</li>)}</ul>}</li>)}</ul></details>}
    {state==='partial'&&<p>{gr?'Μπορείς να επιλέξεις ένα από τα διατηρημένα θέματα.':'You may select a retained candidate.'}</p>}
    {state!=='complete'&&<p>{gr?'Δεν γίνεται αυτόματη χρεώσιμη επανάληψη. Νέα αναζήτηση απαιτεί χωριστή έγκριση χρεώσιμης ανάθεσης.':'No automatic paid retry is performed. A new search requires separate approval of a paid assignment.'}</p>}
  </section>;
}

export default function NyraLab({lang,token,onUnauthorized}) {
  const gr=lang==='el',access=useRef({token,onUnauthorized});access.current={token,onUnauthorized};
  const mounted=useRef(true),inFlight=useRef(false),control=useRef(null),stop=useRef(false);
  const [topic,setTopic]=useState(''),[direction,setDirection]=useState(''),[language,setLanguage]=useState(gr?'gr':'en'),[format,setFormat]=useState('signal');
  const [model,setModel]=useState('gpt-6.1-sol'),[budget,setBudget]=useState('3'),[auto,setAuto]=useState(false);
  const [work,setWork]=useState(null),[history,setHistory]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState(null),[version,setVersion]=useState(-1),[revision,setRevision]=useState('');
  const [cooldown,setCooldown]=useState(0);
  const [topicPreviews,setTopicPreviews]=useState(null);
  const phaseNames={research:gr?'Έρευνα':'Research',evidence:gr?'Ανάκτηση πηγών':'Source retrieval',draft:gr?'Συγγραφή':'Writing',review:gr?'Έλεγχος':'Review',proposals:gr?'Προτάσεις θεμάτων':'Topic proposals',paused:gr?'Αναμονή έγκρισης διόρθωσης':'Awaiting repair approval',done:gr?'Ολοκληρώθηκε':'Completed',selection:gr?'Επιλογή θέματος':'Choose a topic',error:gr?'Διακοπή':'Stopped'};
  const drafts=work?.state.drafts||[],current=version<0?drafts.at(-1):drafts[version],research=work?.state.research;
  const topicProposals=work?.state.proposals,topicWorkId=work?.kind==='topics'&&work.state.stage==='selection'?work.id:null;
  const api=operationsConfig.supabaseUrl+'/functions/v1/nyra-api';
  const errors={BUDGET_EXCEEDED:gr?'Η εκτίμηση του επόμενου σταδίου υπερβαίνει τον προϋπολογισμό. Η εργασία αποθηκεύτηκε.':'The next stage estimate exceeds the budget. Your work is saved.',PROVIDER_LIMIT:gr?'Το API επέστρεψε όριο χρήσης ή διαθέσιμου υπολοίπου.':'The API reported a usage or balance limit.',WORK_BUSY:gr?'Η εργασία εκτελείται ήδη. Ανανέωσε το ιστορικό σε λίγο.':'This work is already running. Refresh history shortly.',INVALID_PRESENTATION:gr?'Έλεγξε τα πεδία: έως 5 hashtags χωρίς κενά, έγκυροι HTTPS σύνδεσμοι και πλήρη στοιχεία για επιβεβαιωμένη εικόνα.':'Check the fields: up to five hashtags without spaces, valid HTTPS URLs and complete details for a confirmed image.',STALE_PRESENTATION:gr?'Η παρουσίαση έχει νεότερη αποθήκευση. Άνοιξε ξανά την εργασία από το ιστορικό.':'A newer presentation was saved. Reopen this work from history.',INTERRUPTED_COST_UNKNOWN:gr?'Η εργασία διακόπηκε και η χρέωση δεν επιβεβαιώθηκε. Διατηρήθηκε η εκτίμηση κόστους.':'The work was interrupted and billing is unconfirmed. Its cost allowance was retained.'};
  async function call(path,payload,signal=control.current?.signal) {
    const jwt=await access.current.token();
    const response=await fetch(api+path,{method:payload===undefined?'GET':'POST',credentials:'omit',headers:{Authorization:'Bearer '+jwt,Accept:'application/json',...(payload===undefined?{}:{'Content-Type':'application/json'})},body:payload===undefined?undefined:JSON.stringify(payload),signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(125000)])});
    const data=await response.json();if(!response.ok){if(response.status===401)await access.current.onUnauthorized();const failure=new Error(data.error||'SERVICE_UNAVAILABLE');if(response.status===409&&data.error==='WORKER_COOLDOWN_REQUIRED')failure.admission=data;throw failure;}return data;
  }
  function accept(w,loadSettings=false){if(!mounted.current)return;setWork(w);setVersion(-1);if(loadSettings){setModel(w.model);setBudget(String(w.budget));setAuto(w.auto_repairs);}}
  async function refreshHistory(){const h=await call('/work');if(mounted.current)setHistory(h.work);}
  async function action(fn){if(inFlight.current)return;inFlight.current=true;control.current=new AbortController();stop.current=false;setBusy(true);setError('');try{await fn();}catch(e){if(mounted.current)setError(errors[e.message]||e.message);}finally{try{await refreshHistory();}catch{}inFlight.current=false;if(mounted.current)setBusy(false);}}
  useEffect(()=>{mounted.current=true;action(async()=>{const s=await call('/status');if(mounted.current)setStatus(s);});return()=>{mounted.current=false;control.current?.abort();};},[]);
  useEffect(()=>{
    if(!topicWorkId||!topicProposals?.topics?.length)return;
    const controller=new AbortController();
    const receive=images=>{
      if(!controller.signal.aborted)setTopicPreviews({topicWorkId,topicProposals,images});
    };
    call('/work/'+encodeURIComponent(topicWorkId)+'/topic-images',undefined,controller.signal)
      .then(data=>receive(data.images||[])).catch(()=>receive([]));
    return ()=>controller.abort();
  },[topicWorkId,topicProposals]);
  async function run(w){let next=w;while(!stop.current&&!['done','selection','paused','error'].includes(next.state.stage)){const admitted=await callAdmittedStep({call,work:next,stopped:()=>stop.current||!mounted.current,wait:ms=>new Promise((resolve,reject)=>{const timer=setTimeout(done,ms),signal=control.current.signal;function done(){signal.removeEventListener('abort',cancel);resolve();}function cancel(){clearTimeout(timer);signal.removeEventListener('abort',cancel);reject(new Error('ABORTED'));}if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true});}),onWait:seconds=>{if(mounted.current)setCooldown(seconds);}});if(!admitted)break;next=admitted;accept(next);if(next.active_seq!==null)break;}if(next.state.error)setError(errors[next.state.error]||next.state.error);}
  async function create(kind,selected){await action(async()=>{const w=await call('/work',{kind,topic,direction,language,format,model,budget:Number(budget),auto_repairs:auto,...selected});accept(w);await run(w);});}
  async function open(id){await action(async()=>accept(await call('/work/'+id),true));}
  async function saveSettings(resume=false){await action(async()=>{const w=await call('/work/'+work.id+'/settings',{model,budget:Number(budget),auto_repairs:auto,resume});accept(w);if(resume)await run(w);});}
  async function reassess(){await action(async()=>{const w=await call('/work/'+work.id+'/reassess',{seq:work.seq,draft_id:work.state.drafts.at(-1).run.id,prompt_version:status.prompt_version});accept(w);await run(w);});}
  async function savePresentation(payload){
    if(inFlight.current)throw new Error(gr?'Περίμενε να ολοκληρωθεί η τρέχουσα εργασία.':'Wait for the current operation.');
    inFlight.current=true;control.current=new AbortController();setBusy(true);setError('');
    try{const next=await call('/work/'+work.id+'/presentation',payload);if(mounted.current)setWork(next);}
    catch(e){throw new Error(errors[e.message]||e.message);}
    finally{inFlight.current=false;if(mounted.current)setBusy(false);}
  }
  async function revise(e){e.preventDefault();await action(async()=>{const w=await call('/work/'+work.id+'/revision',{revision_note:revision,version});accept(w);setRevision('');await run(w);});}
  async function importHistory(event){const file=event.target.files?.[0];if(!file)return;event.target.value='';await action(async()=>{if(file.size>2000000)throw new Error('PAYLOAD_TOO_LARGE');const content=JSON.parse(await file.text());const w=await call('/import',{export:content,model,budget:Number(budget),auto_repairs:auto});accept(w);});}
  function download(){if(!work)return;const blob=new Blob([JSON.stringify({export_version:2,exported_at:new Date().toISOString(),work,drafts},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='nyra-work-'+work.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  const preferences=<div className="nyra-options">
    <label>{gr?'Μοντέλο':'Model'}<select value={model} onChange={e=>setModel(e.target.value)}>{MODELS.map(m=><option key={m} value={m}>{names[m]}</option>)}</select></label>
    <label>{gr?'Προϋπολογισμός ανά ανάθεση (USD)':'Budget per assignment (USD)'}<input type="number" min="0.10" max="100" step="0.10" value={budget} onChange={e=>setBudget(e.target.value)} required /></label>
    <label className="nyra-check"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)} />{gr?'Αυτόματες διορθώσεις (έως δύο)':'Automatic repairs (up to two)'}</label>
  </div>;
  return <section className="nyra-lab" aria-labelledby="nyra-title">
    <div className="ops-panel"><p className="ops-eyebrow">NYRA / PRIVATE EDITORIAL LAB</p><h2 id="nyra-title">{gr?'Έρευνα, επιλογή, συντακτική κρίση.':'Research, selection, editorial judgment.'}</h2>
      <p className="nyra-notice">{gr?'Οι εργασίες, οι πηγές και οι εκδόσεις αποθηκεύονται στο ιδιωτικό ιστορικό. Κάθε εκτέλεση μοντέλου χρεώνεται μέσω του API. Η επιλογή θέματος εγκρίνει μόνο την έναρξη συγγραφής. Η δημοσίευση άρθρων δεν είναι ακόμη ενεργή.':'Work, sources and versions are saved in private history. Model calls use the paid API. Topic selection approves writing only. Article publishing is not enabled yet.'}</p>
      {status&&<p>{status.prompt_version} · {gr?'Προεπιλογή: Sol · Τιμές':'Default: Sol · Prices'} {status.price_date}</p>}
      <form onSubmit={e=>{e.preventDefault();create('article');}}><fieldset disabled={busy} className="nyra-fields">
        {preferences}
        <p>{gr?'Ο προϋπολογισμός ελέγχεται πριν από κάθε στάδιο βάσει εκτίμησης. Δεν είναι εγγυημένο πλαφόν χρέωσης OpenAI. Άγνωστες χρεώσεις κρατούν δεσμευμένη την εκτίμηση.':'Budget is checked before each stage using an estimate. It is not a guaranteed OpenAI billing cap. Unknown charges retain their allowance.'}</p>
        <details><summary>{gr?'Τιμές μοντέλων και χρέωση':'Model prices and billing'}</summary><table><thead><tr><th>{gr?'Μοντέλο':'Model'}</th><th>Input / 1M</th><th>Output / 1M</th></tr></thead><tbody>{Object.entries(status?.models||{}).map(([id,p])=><tr key={id}><td>{p.label}</td><td>${p.input}</td><td>${p.output}</td></tr>)}</tbody></table><p>{gr?'Η έξοδος περιλαμβάνει εσωτερική συλλογιστική. Cache και αναζήτηση υπολογίζονται χωριστά. Οι εκτιμήσεις δεν περιλαμβάνουν φόρους ή χρεώσεις φιλοξενίας.':'Output includes reasoning. Cache and search are calculated separately. Estimates exclude taxes and hosting.'}</p></details>
        <label>{gr?'Θέμα ή ερώτημα':'Topic or question'}<textarea value={topic} onChange={e=>setTopic(e.target.value)} rows={3} maxLength={4000} required /></label>
        <label>{gr?'Κατεύθυνση / προαιρετικό υλικό':'Direction / optional material'}<textarea value={direction} onChange={e=>setDirection(e.target.value)} rows={3} maxLength={2000} /></label>
        <div className="nyra-options"><label>{gr?'Γλώσσα':'Language'}<select value={language} onChange={e=>setLanguage(e.target.value)}><option value="gr">Ελληνικά</option><option value="en">English</option></select></label><label>{gr?'Μορφή':'Format'}<select value={format} onChange={e=>setFormat(e.target.value)}><option value="signal">Signal · 500–800</option><option value="essay">Signal Essay · 1.200–1.800</option></select></label></div>
        <button type="submit" className="ops-button">{gr?'Νέα ανάθεση: έρευνα και προσχέδιο':'New assignment: research and draft'}</button>
        <button type="button" onClick={()=>create('topics')}>{gr?'Πρότεινε έως τρία αξιόλογα θέματα επικαιρότητας':'Suggest up to three worthwhile current topics'}</button>
        <p data-editorial-scope>{gr?'Πρώτα τεχνολογία και AI, έπειτα επιχειρήσεις και επαγγελματική ανάπτυξη. Κοινωνικά θέματα μόνο με ουσιαστική σύνδεση με αυτούς τους άξονες. Ευκαιρίες και αρνητικές επιπτώσεις, από την Ελλάδα και το εξωτερικό, με συγκεκριμένη αξία για τον αναγνώστη. Η αναζήτηση θεμάτων χρεώνεται.':'Technology and AI first, then business and professional development. Social stories require a substantive connection to these areas. Opportunities and negative impacts, from Greece and abroad, with concrete reader value. Topic research is paid.'}</p>
      </fieldset></form>
      {error&&<p role="alert" className="ops-error">{error}</p>}
      {busy&&<p role="status">{cooldown?(gr?`Αναμονή έως ${cooldown} δευτερόλεπτα πριν από το επόμενο στάδιο, χωρίς νέα χρέωση.`:`Waiting up to ${cooldown} seconds before the next stage; no new charge.`):(phaseNames[work?.state.stage]|| (gr?'Φόρτωση…':'Loading…'))+'…'} <button onClick={()=>{stop.current=true;}}>{gr?'Παύση μετά το τρέχον στάδιο':'Pause after this stage'}</button></p>}
    </div>
    <div className="ops-panel"><h3>{gr?'Ιστορικό εργασιών':'Work history'}</h3><button disabled={busy} onClick={()=>action(refreshHistory)}>{gr?'Ανανέωση ιστορικού':'Refresh history'}</button>
      {!history.length&&<p>{gr?'Δεν υπάρχουν αποθηκευμένες εργασίες. Οι παλαιότερες δοκιμές της συνεδρίας δεν μεταφέρονται αυτόματα.':'No saved work yet. Earlier session-only trials are not transferred automatically.'}</p>}
      <label>{gr?'Εισαγωγή παλαιών προσχεδίων (JSON)':'Import earlier drafts (JSON)'}<input type="file" accept="application/json,.json" disabled={busy} onChange={importHistory} /></label>
      <ul>{history.map(h=><li key={h.id}><button disabled={busy} onClick={()=>open(h.id)}>{h.title}</button> · {new Date(h.created_at).toLocaleString(gr?'el-GR':'en-GB')} · {names[h.model]} · {usd(h.spent)}</li>)}</ul>
    </div>
    {work&&<div className="ops-panel"><h3>{work.title}</h3><p role="status">{work.kind==='topics'&&work.state.stage==='selection'&&!(work.state.proposals?.topics||[]).some(t=>readerSelectable(t,work.state.proposals.sources))?(work.state.proposals?.status==='empty'?(gr?'Δεν βρέθηκαν κατάλληλα θέματα':'No suitable topics found'):(gr?'Καμία έγκυρη πρόταση':'No valid proposals')):phaseNames[work.state.stage]} · {names[work.model]} · {gr?'Υπολογισμένο / δεσμευμένο':'Accounted / reserved'} {usd(work.spent)} / {usd(work.budget)}</p>
      <p>{gr?'Εκτίμηση επόμενου σταδίου: ':'Next stage estimate: '}{usd(work.next_estimate)}</p>
      {work.state.imported&&<p>{gr?'Εισαγόμενο ιστορικό. Τα παλιά ποσά και οι αξιολογήσεις δεν πιστοποιούνται από τη νέα καταγραφή. Για νέα επεξεργασία ξεκίνησε ανάθεση με το ίδιο θέμα.':'Imported history. Earlier charges and reviews are not verified by the new ledger. Start a new assignment with the same topic to continue.'}</p>}
      <div className="nyra-actions"><button disabled={busy} onClick={()=>saveSettings(false)}>{gr?'Εφαρμογή μοντέλου και προϋπολογισμού σε αυτή την εργασία':'Apply model and budget to this work'}</button>
      {work.can_reassess_editorial_policy?<button disabled={busy||!status} onClick={reassess}>{gr?'Επανέλεγχος του ίδιου προσχεδίου με τις ενημερωμένες οδηγίες (με χρέωση)':'Review this draft under the updated guidelines (paid)'}</button>:['paused','error'].includes(work.state.stage)&&work.kind!=='topics'?<button disabled={busy} onClick={()=>saveSettings(true)}>{gr?'Συνέχεια με τις επιλεγμένες ρυθμίσεις (με χρέωση)':'Continue with selected settings (paid)'}</button>:!['done','selection','paused','error'].includes(work.state.stage)&&<button disabled={busy||work.active_seq!==null} onClick={()=>action(()=>run(work))}>{gr?'Συνέχεια εργασίας':'Continue work'}</button>}
      {work.active_seq!==null&&<button disabled={busy} onClick={()=>action(async()=>accept(await call('/work/'+work.id+'/recover',{})))}>{gr?'Ανάκτηση διακοπής μετά από 5 λεπτά':'Recover interruption after 5 minutes'}</button>}
      <button onClick={download}>{gr?'Λήψη εργασίας και εκδόσεων':'Download work and versions'}</button></div>
      {work.kind==='topics'&&work.state.stage==='error'&&<p role="status">{gr?'Η αποτυχημένη αναζήτηση και η χρέωσή της διατηρούνται. Δεν επαναλαμβάνεται αυτόματα· νέα αναζήτηση απαιτεί χωριστή έγκριση χρεώσιμης ανάθεσης.':'The failed discovery and its charge are preserved. It is not retried automatically; a new paid discovery requires separate approval.'}</p>}
      {work.steps?.length>0&&<div className="nyra-table"><table><thead><tr><th>{gr?'Στάδιο':'Stage'}</th><th>{gr?'Μοντέλο':'Model'}</th><th>Input</th><th>Output</th><th>USD</th><th>{gr?'Κατάσταση':'Status'}</th></tr></thead><tbody>{work.steps.map(s=><tr key={s.seq}><td>{s.seq+1}. {phaseNames[s.stage]}</td><td>{names[s.model]}</td><td>{s.usage?.input_tokens??'—'}</td><td>{s.usage?.output_tokens??'—'}</td><td>{usd(s.cost??s.reserved)}{s.cost===null?' *':''}</td><td>{s.status}{s.error?' · '+s.error:''}</td></tr>)}</tbody></table><small>{gr?'* Δεσμευμένη εκτίμηση, χωρίς επιβεβαιωμένη κατανάλωση. Όλα τα ποσά είναι εκτιμήσεις· το Billing του API είναι το οριστικό παραστατικό.':'* Reserved estimate without confirmed usage. All amounts are estimates; API billing is authoritative.'}</small></div>}
      {drafts.length>0&&<label>{gr?'Έκδοση άρθρου':'Article version'}<select value={version} onChange={e=>setVersion(Number(e.target.value))}><option value={-1}>{gr?'Τελευταία':'Latest'}</option>{drafts.map((d,i)=><option key={d.run.id} value={i}>{i+1}. {d.article.title} · {d.run.model}</option>)}</select></label>}
    </div>}
    {work?.state.proposal_diagnostics&&<details><summary>{gr?'Διάγνωση αποτελέσματος':'Result diagnostics'}</summary><ul>{work.state.proposal_diagnostics.issues.map((v,i)=><li key={i}>{v.field} · {v.code}</li>)}</ul></details>}
    {topicProposals&&<TopicProposalResults key={work?.id} proposals={topicProposals} gr={gr} busy={busy}
      images={topicPreviews?.topicWorkId===topicWorkId&&topicPreviews?.topicProposals===topicProposals?topicPreviews.images:topicWorkId?null:[]}
      onImageLookup={topicWorkId?async (topicIndex,file)=>{
        const query=new URLSearchParams({topic:String(topicIndex),file});
        return (await call('/work/'+encodeURIComponent(topicWorkId)+'/topic-images?'+query)).image;
      }:undefined}
      onSelect={i=>create('article',{selected_from:work.id,selected_index:i})}/>}
    {!current&&<div className="ops-panel"><h3>{gr?'Παρουσίαση άρθρου και κοινοποίηση':'Article presentation and sharing'}</h3><p>{gr?'Σε κάθε προσχέδιο θα εμφανίζονται επεξεργάσιμα πεδία για θεματικές ετικέτες, 3–5 hashtags, τίτλο και κείμενο κοινοποίησης, περιγραφή εικόνας και στοιχεία χρήσης. Η συμπλήρωση και αποθήκευσή τους δεν καλεί το API.':'Each draft will have editable topic labels, 3–5 hashtags, sharing title and text, an image brief and image attribution. Editing and saving these fields does not call the API.'}</p><p>{(status?.hashtag_labels?.[language]||[]).join(' · ')}</p></div>}
    {current && <article className="ops-panel nyra-article">
      <p className="ops-eyebrow">{gr ? 'ΠΡΟΣΧΕΔΙΟ / ΧΡΕΙΑΖΕΤΑΙ ΣΥΝΤΑΚΤΙΚΟ ΕΛΕΓΧΟ' : 'DRAFT / EDITORIAL REVIEW REQUIRED'}</p>
      <h2>{current.article.title}</h2><p className="nyra-summary">{current.article.summary}</p>
      <p className="nyra-meta">{current.assignment.language.toUpperCase()} · {current.article.word_count} {gr ? 'λέξεις' : 'words'} · {current.run.prompt_version} · {current.run.model}</p>
      {!current.article.checks.length && <p role="status">{gr ? 'Η έκταση είναι εκτός ορίου. Χρειάζεται αναθεώρηση.' : 'Length is outside the requested range. A revision is needed.'}</p>}
      <div role="status">
        <p>{!current.automatic_review ? (gr ? 'Ο αυτόματος συντακτικός έλεγχος δεν έχει ολοκληρωθεί.' : 'Automatic editorial review has not completed.') : current.automatic_review.passed ? (gr ? 'Ο αυτόματος έλεγχος ολοκληρώθηκε χωρίς εκκρεμότητες. Ακολουθεί η δική σου αξιολόγηση.' : 'Automatic review completed without outstanding issues. Your editorial review follows.') : (gr ? 'Παραμένουν εκκρεμότητες μετά τον αυτόματο έλεγχο. Το προσχέδιο χρειάζεται αναθεώρηση.' : 'Issues remain after automatic review. The draft needs revision.')}</p>
        {current.automatic_review?.issues.length > 0 && <ul>{current.automatic_review.issues.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      </div>
      {current.automatic_review && <details><summary>{gr ? 'Αυτόματος συντακτικός έλεγχος' : 'Automatic editorial review'}</summary><p>{gr ? 'Κύκλοι αυτόματης διόρθωσης: ' : 'Automatic repair cycles: '}{current.repair_cycles}/2</p><p>{current.automatic_review.revision_instructions}</p><p>{current.automatic_review.research_questions}</p><p>{gr ? 'Ο αυτοέλεγχος δεν αποτελεί ανεξάρτητη επαλήθευση των γεγονότων ή έγκριση δημοσίευσης.' : 'Self-review is not independent fact verification or publication approval.'}</p></details>}
      {current.article.paragraphs.map((p, i) => <p key={i}>{p.text}{p.source_urls.map(url => <sup key={url}> {sourceLink({ url }, '[' + (current.sources.findIndex(s => s.url === url) + 1) + ']')}</sup>)}</p>)}
      {current.research?.source_records && <details><summary>{gr ? 'Καταγεγραμμένα αποσπάσματα πηγών' : 'Captured source excerpts'}</summary>
        <p>{gr ? 'Επιλεγμένο περιεχόμενο που ανακτήθηκε από την εφαρμογή. Η αντιστοίχιση με τους ισχυρισμούς ελέγχεται χωριστά· δεν πιστοποιείται πλήρης ανάγνωση.' : 'Selected content retrieved by the application. Claim support is reviewed separately; this does not certify full reading.'}</p>
        {current.research.source_records.map(r => <div key={r.source_url}><p>{sourceLink({ url: r.source_url })} · {r.retrieved_at} · {r.status === 'captured' ? (gr ? 'Ανακτήθηκε απόσπασμα' : 'Excerpt captured') : (gr ? 'Δεν ανακτήθηκε: ' : 'Not retrieved: ') + r.limitation}</p>
          {r.excerpts.map(e => <div key={e.id}><small>{e.id} · {gr ? 'Χαρακτήρες' : 'Characters'} {e.start}–{e.end}</small><blockquote>{e.text}</blockquote></div>)}</div>)}
      </details>}
      <details><summary>{gr ? 'Πηγές και πρόσβαση' : 'Sources and access'}</summary><ol>{current.sources.map(s => <li key={s.url}>{sourceLink(s)} <small>· {s.access === 'opened_page' ? (gr ? 'Καταγεγραμμένο άνοιγμα σελίδας' : 'Recorded page open') : (gr ? 'Αποτέλεσμα αναζήτησης / παραπομπή' : 'Search result / citation')}</small></li>)}</ol><p>{gr ? 'Η προέλευση των παραπομπών ελέγχθηκε. Η ακρίβεια και η αντιστοίχιση κάθε ισχυρισμού χρειάζονται συντακτικό έλεγχο.' : 'Citation provenance was checked. Accuracy and claim-level support require editorial review.'}</p></details>
      <details><summary>{gr ? 'Σημείωμα προς τον Ηλία' : 'Editorial note'}</summary>
        <h3>{gr ? 'Κεντρική θέση' : 'Thesis'}</h3><p>{current.article.thesis}</p>
        <h3>{gr ? 'Τι προσθέτει' : 'Original contribution'}</h3><p>{current.article.original_contribution}</p>
        <h3>{gr ? 'Ισχυρότερη αντίρρηση' : 'Strongest counterargument'}</h3><p>{current.article.counterargument}</p>
        <p>{current.article.editor_note}</p><ul>{current.article.uncertainties.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </details>
      {status?.publication_preparation===true&&<NyraFinalPublication key={work.id+':'+current.run.id} work={work} draft={current} index={version<0?drafts.length-1:version} gr={gr} call={call} assetPreview={async(workId,assetId,sha)=>{const jwt=await access.current.token();const r=await fetch(api+'/publication/asset',{method:'POST',credentials:'omit',headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body:JSON.stringify({work_id:workId,asset_id:assetId}),signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error('PRIVATE_IMAGE_UNAVAILABLE');const blob=await r.blob(),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');if(digest!==sha)throw Error('IMAGE_HASH_MISMATCH');return URL.createObjectURL(blob);}} onEdited={w=>accept(w,true)} onSavePresentation={savePresentation} upload={async form=>{const jwt=await access.current.token();const r=await fetch(api+'/publication/upload',{method:'POST',credentials:'omit',headers:{Authorization:'Bearer '+jwt},body:form,signal:AbortSignal.timeout(60000)});const data=await r.json();if(!r.ok)throw Error(data.error||'INSPECTION_UNAVAILABLE');return data;}}/>}
      <NyraPresentation gr={gr} workId={work.id} draft={current} index={version<0?drafts.length-1:version} busy={busy} status={status} onSave={savePresentation}
        restoreImages={work.can_restore_initial_images ? async()=> (await call('/work/'+work.id+'/initial-images',{})).image_search : undefined} />
      <form onSubmit={revise}><label>{gr ? 'Οδηγία αναθεώρησης' : 'Revision instruction'}<textarea value={revision} onChange={e => setRevision(e.target.value)} required maxLength={3000} /></label><button disabled={busy||work.state.imported} type="submit">{gr ? 'Αναθεώρηση με χρέωση' : 'Revise (paid)'}</button></form>
    </article>}
    {research&&<details className="ops-panel"><summary>{gr?'Τελευταία έρευνα':'Latest research'}</summary><ResearchText text={research.report} annotations={research.annotations} /></details>}
  </section>;
}
