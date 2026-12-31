import {ownerEditedWork} from './owner-edit.mjs';
import { createNyraHandler, assignmentPayload, seal, unseal, safeUrl, validateArticle, researchActions } from './api.mjs';
import { PROMPT_VERSION } from './instructions.mjs';
import { MODELS, PRICE_DATE, usageCost, stageEstimate } from './costs.mjs';
import { proposeTopics, ProposalValidationError, DISCOVERY_POLICY } from './proposals.mjs';
import {readerSelectable} from './reader-eligibility.mjs';
import { emptyPresentation, validatePresentation, presentationStatus, presentationRightsTransition, TOPIC_LABELS, HASHTAG_LABELS } from './presentation.mjs';
import { commonsFile, initialCommonsCitations, resolveTopicPreviewImages, restoreCommonsImages } from './image-search.mjs';
const fail = code => { throw new Error(code); };
const terminal = new Set(['done','selection','paused','error']);
// Supabase Free workers have a 150s total lifetime across multiple requests.
// Admit a stage only while its full timeout plus finalization margin fits.
const STAGE_WALL_MS = { research: 105000, proposals: 105000, draft: 110000, review: 90000, evidence: 25000 };
export function workerCooldown(stage, ageMs) {
  const age = Math.max(0, ageMs), duration = STAGE_WALL_MS[stage];
  return duration && age + duration + 15000 >= 150000 ? Math.max(5, Math.ceil((150000 - age) / 1000) + 5) : 0;
}
const priorEditorialPolicies = new Set(['nyra-core-0.6','nyra-core-0.7','nyra-core-0.8','nyra-core-0.9']);
export function canReassessEditorialPolicy(work) {
  const draft=work.state.drafts?.at(-1),review=draft?.automatic_review;
  return work.active_seq===null&&!work.state.imported&&['paused','done'].includes(work.state.stage)
    &&typeof draft?.run?.id==='string'&&review?.passed===false
    &&priorEditorialPolicies.has(review.run?.prompt_version)
    &&typeof draft.run.research_id==='string'&&review.run.research_id===draft.run.research_id&&work.state.research?.research_id===draft.run.research_id
    &&!(work.state.policy_reassessments||[]).some(r=>r.to_prompt===PROMPT_VERSION&&r.draft_id===draft.run.id);
}
function initialImageCitations(work) {
  return work.kind==='article'&&!work.state.imported ? initialCommonsCitations(work.state.drafts?.[0]?.research) : [];
}
export function publicWork(work, steps = []) {
  const clean = value => Array.isArray(value) ? value.map(clean) : value && typeof value==='object' ? Object.fromEntries(Object.entries(value).filter(([k])=>!['ticket','owner_id'].includes(k)).map(([k,v])=>[k,clean(v)])) : value;
  const result = clean(work);
  if(result.state.drafts)result.state.drafts=result.state.drafts.map(d=>({...d,presentation:d.presentation||emptyPresentation(d.article)}));
  result.steps = steps;
  result.can_reassess_editorial_policy=canReassessEditorialPolicy(work);
  result.can_restore_initial_images=initialImageCitations(work).length>0;
  const nextStage=result.can_reassess_editorial_policy?'review':['paused','error'].includes(work.state.stage)?work.state.resume_stage:work.state.stage;
  result.next_estimate = !nextStage||['done','selection'].includes(nextStage) ? 0 : stageEstimate(work.model,nextStage,work.state);
  result.price_date = PRICE_DATE;
  return result;
}
function settings(b) {
  const model = b.model || 'gpt-6.1-sol', budget = Number(b.budget);
  if(!MODELS[model]) fail('INVALID_MODEL');
  if(!Number.isFinite(budget)||budget<.10||budget>100) fail('INVALID_BUDGET');
  if(typeof b.auto_repairs!=='boolean') fail('INVALID_FIELDS');
  return {model,budget,auto_repairs:b.auto_repairs};
}
export function advanceState(state, stage, data, autoRepairs) {
  const s=structuredClone(state);
  if(stage==='proposals') { s.proposals=data; s.stage='selection'; }
  if(stage==='research') { delete s.previous_article; s.research=data; s.stage='evidence'; }
  if(stage==='evidence') { s.research={...s.research,...data}; s.stage='draft'; }
  if(stage==='draft') {
    const presentation={...(data.article.presentation||emptyPresentation(data.article)),revision:0};
    presentation.cover={...(presentation.cover||emptyPresentation().cover),rights_confirmed:false};
    s.drafts.push({...data,presentation,research:s.research,automatic_review:null,repair_cycles:s.cycle,review_history:[],article:{...data.article,status:'needs_revision'}});
    delete s.previous_article;
    s.stage='review';
  }
  if(stage==='review') {
    const d=s.drafts.at(-1); d.automatic_review=data; d.review_history=[...(s.reviews||[]),data];
    d.article.status=data.passed?'pending_review':'needs_revision';
    s.reviews=d.review_history;
    if(data.passed||s.cycle>=2) s.stage='done';
    else {
      s.feedback=[data.research_questions,data.revision_instructions,...data.issues].filter(Boolean).join('\n').slice(0,5000);
      s.research_focus=[data.research_questions,data.revision_instructions,...data.issues].filter(Boolean).join('\n').slice(0,3000);
      s.previous_article=d.article;
      s.cycle++;
      s.stage=data.needs_research?'research':'draft';
      if(!autoRepairs) {s.resume_stage=s.stage;s.stage='paused';}
    }
  }
  return s;
}
export function createWorkspaceHandler({ db,env,fetcher=fetch,sourceFetcher=fetch,now=Date.now,workerStartedAt=null,allowOwnerEditing=false }) {
  const core = createNyraHandler({db,env,fetcher,sourceFetcher,now});
  const checked = async promise => {const r=await promise;if(r.error) fail('STORAGE_UNAVAILABLE');return r.data;};
  const getWork = async(id,owner)=> {if(!/^[\da-f-]{36}$/.test(id)) fail('NOT_FOUND');const w=await checked(db.from('nyra_work').select('*').eq('id',id).eq('owner_id',owner).maybeSingle());if(!w)fail('NOT_FOUND');return w;};
  const withSteps = async w => publicWork(w,await checked(db.from('nyra_steps').select('*').eq('work_id',w.id).order('seq')));
  return async req => {
    // Reuse established origin, Auth.getUser, allowlist and MFA checks for every route.
    const authUrl=new URL(req.url);authUrl.pathname=authUrl.pathname.replace(/\/nyra-api.*$/,'/nyra-api/status');
    const authResponse=await core(new Request(authUrl,{method:req.method==='OPTIONS'?'OPTIONS':'GET',headers:req.headers,signal:req.signal}));
    if(req.method==='OPTIONS'||!authResponse.ok) return authResponse;
    const headers=new Headers(authResponse.headers);
    const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
    try {
      const path=new URL(req.url).pathname.replace(/^.*\/nyra-api/,'').replace(/\/$/,'');
      if(path==='/status'&&req.method==='GET') return reply({...await authResponse.json(),prompt_version:PROMPT_VERSION,model:'gpt-6.1-sol',models:MODELS,price_date:PRICE_DATE,persistence:'database',budget_control:'estimated_preflight',topic_labels:TOPIC_LABELS,hashtag_labels:HASHTAG_LABELS,presentation_editing:true,image_search:true,owner_content_editing:allowOwnerEditing===true,publishing:false});
      const {data:user}=await db.auth.getUser(req.headers.get('authorization').slice(7));
      if(!user?.user?.id) fail('UNAUTHORIZED');const owner=user.user.id;
      let b={};
      if(req.method==='POST') {const text=await req.text();if(new TextEncoder().encode(text).length>(path==='/import'?2000000:16000))fail('PAYLOAD_TOO_LARGE');try{b=JSON.parse(text);}catch{fail('INVALID_JSON');}}
      if(path==='/import'&&req.method==='POST') {
        const entries=b.export?.drafts;
        if(!Array.isArray(entries)||!entries.length||entries.length>30)fail('INVALID_FIELDS');
        const drafts=entries.map((d,i)=>{
          const assignment=assignmentPayload(d.assignment);
          const sources=(d.sources||[]).map(s=>({url:safeUrl(s.url),title:typeof s.title==='string'?s.title.slice(0,500):'',access:'imported_reference'})).filter(s=>s.url).slice(0,60);
          const article=validateArticle({...d.article,paragraphs:(d.article?.paragraphs||[]).map(p=>({...p,evidence_ids:[]}))},sources,assignment.format);
          const importedPresentation=validatePresentation(d.presentation||d.article.presentation||emptyPresentation(article));
          importedPresentation.cover.rights_confirmed=false;
          return {assignment,presentation:{...importedPresentation,revision:0},article:{...article,status:'needs_revision'},sources,automatic_review:null,repair_cycles:0,run:{id:crypto.randomUUID(),model:typeof d.run?.model==='string'?d.run.model.slice(0,100):'imported',prompt_version:'imported',created_at:new Date(now()).toISOString()},research:{assignment,report:typeof d.research?.report==='string'?d.research.report.slice(0,25000):'',annotations:[],source_records:[]}};
        });
        const assignment=drafts.at(-1).assignment;
        const row=await checked(db.from('nyra_work').insert({owner_id:owner,title:assignment.topic+' / import',kind:'article',...settings(b),state:{assignment,stage:'done',imported:true,cycle:0,drafts,reviews:[]}}).select('*').single());
        return reply(await withSteps(row));
      }
      if(path==='/work'&&req.method==='GET') {
        const rows=await checked(db.from('nyra_work').select('id,title,kind,model,budget,spent,seq,active_seq,created_at,updated_at').eq('owner_id',owner).order('created_at',{ascending:false}).limit(100));
        return reply({work:rows});
      }
      if(path==='/work'&&req.method==='POST') {
        const config=settings(b), kind=b.kind==='topics'?'topics':'article';
        let assignment;
        let approval=null;
        if(b.selected_from) {
          const p=await getWork(b.selected_from,owner),index=b.selected_index;
          if(p.kind!=='topics'||!Number.isInteger(index)||!p.state.proposals?.topics[index])fail('INVALID_SELECTION');
          const t=p.state.proposals.topics[index];
          if(p.state.proposals.discovery_policy==='nyra-discovery-0.3'&&!readerSelectable(t,p.state.proposals.sources))fail('INVALID_SELECTION');
          assignment=assignmentPayload({topic:t.title,direction:[t.central_question,t.provisional_thesis,t.original_angle,t.counterargument,...t.source_urls].join('\n').slice(0,2000),language:p.state.assignment.language,format:t.format});
          approval={proposal_work_id:p.id,index,approved_at:new Date(now()).toISOString()};
        } else assignment=assignmentPayload(kind==='topics'?{topic:'Current topic proposals',direction:b.direction||'',language:b.language,format:'signal'}:b);
        const state={assignment,approval,stage:kind==='topics'?'proposals':'research',cycle:0,drafts:[],reviews:[]};
        const row=await checked(db.from('nyra_work').insert({owner_id:owner,title:kind==='topics'?'Επιλογές επικαιρότητας / Editorial shortlist':assignment.topic,kind,...config,state}).select('*').single());
        return reply(await withSteps(row));
      }
      const match=path.match(/^\/work\/([\da-f-]+)(?:\/(step|settings|recover|revision|presentation|edit|reassess|initial-images|topic-images))?$/);
      if(!match)fail('NOT_FOUND');let work=await getWork(match[1],owner);
      if(req.method==='GET'&&!match[2])return reply(await withSteps(work));
      if(req.method==='GET'&&match[2]==='topic-images') {
        if(work.kind!=='topics'||work.state.stage!=='selection')fail('NOT_FOUND');
        const options={fetcher:sourceFetcher,signal:req.signal,now};
        const params=new URL(req.url).searchParams;
        if(!params.size)return reply({images:await resolveTopicPreviewImages(work.state.proposals,options)});
        const index=params.get('topic'),file=params.get('file');
        if(params.size!==2||!/^[0-2]$/.test(index||'')||!work.state.proposals?.topics?.[Number(index)]||!commonsFile(file))fail('INVALID_FIELDS');
        const [image]=await resolveTopicPreviewImages({topics:[{source_urls:[file]}]},options);
        return reply({image});
      }
      if(req.method!=='POST')fail('NOT_FOUND');
      if(match[2]==='initial-images') {
        const citations=initialImageCitations(work);
        if(!citations.length)fail('NOT_FOUND');
        const image_search=await restoreCommonsImages(citations,{fetcher:sourceFetcher,signal:req.signal,now});
        return reply({image_search:{requested:image_search.requested,returned:image_search.returned,candidates:image_search.candidates}});
      }
      if(match[2]==='reassess') {
        // Explicit same-work review under a changed policy, never a replay of a
        // provider call or a reset of repair cycles, ledger or unknown costs.
        if(work.active_seq!==null)fail('WORK_BUSY');
        if(b.seq!==work.seq||b.draft_id!==work.state.drafts?.at(-1)?.run?.id||b.prompt_version!==PROMPT_VERSION)fail('STALE_EDITORIAL_VERSION');
        if(!canReassessEditorialPolicy(work))fail('EDITORIAL_REASSESSMENT_UNAVAILABLE');
        const draft=work.state.drafts.at(-1);
        const state={...work.state,stage:'review',policy_reassessments:[...(work.state.policy_reassessments||[]),{draft_id:draft.run.id,from_prompt:draft.automatic_review.run.prompt_version,to_prompt:PROMPT_VERSION,requested_at:new Date(now()).toISOString(),previous_stage:work.state.stage,previous_resume_stage:work.state.resume_stage||null}]};
        // Compare-and-swap also rejects simultaneous settings/presentation changes
        // or a newly reserved step between this read and the write.
        const updatedAt=new Date(Math.max(now(),new Date(work.updated_at).getTime()+1)).toISOString();
        const saved=await checked(db.from('nyra_work').update({state,updated_at:updatedAt}).eq('id',work.id).eq('owner_id',owner).eq('seq',work.seq).eq('updated_at',work.updated_at).is('active_seq',null).select('*').maybeSingle());
        if(!saved)fail('STALE_EDITORIAL_VERSION');
        return reply(await withSteps(saved)); // no reservation or provider entry
      }
      if(match[2]==='edit') {
        if(allowOwnerEditing!==true)fail('NOT_FOUND');
        const row=ownerEditedWork(work,b,{now:now()});
        return reply(await withSteps(await checked(db.from('nyra_work').insert(row).select('*').single())));
      }
      if(match[2]==='presentation') {
        if(!Number.isInteger(b.version)||b.version<0||!work.state.drafts[b.version]||!Number.isInteger(b.expected_revision)||b.expected_revision<0)fail('INVALID_VERSION');
        const presentation=presentationRightsTransition(work.state.drafts[b.version].presentation,validatePresentation(b.presentation),{confirmRights:b.confirm_rights===true});
        const saved=await checked(db.rpc('nyra_save_presentation',{p_id:work.id,p_owner:owner,p_version:b.version,p_expected_revision:b.expected_revision,p_presentation:{...presentation,checks:presentationStatus(presentation)}}));
        if(saved!=='OK')fail(saved);
        return reply(await withSteps(await getWork(work.id,owner)));
      }
      if(match[2]==='revision') {
        if(work.active_seq!==null)fail('WORK_BUSY');
        if(work.state.imported)fail('IMPORTED_RESEARCH_REQUIRES_NEW_ASSIGNMENT');
        const index=b.version===-1?work.state.drafts.length-1:b.version;
        const previous=work.state.drafts[index];
        if(!previous||typeof b.revision_note!=='string'||!b.revision_note.trim()||b.revision_note.length>3000)fail('INVALID_FIELDS');
        const state={assignment:work.state.assignment,approval:work.state.approval,revision_of:{id:work.id,version:index},stage:'draft',cycle:0,drafts:[],reviews:[],research:previous.research,previous_article:previous.article,revision_note:b.revision_note.trim()};
        const row=await checked(db.from('nyra_work').insert({owner_id:owner,title:work.title+' / revision',kind:'article',model:work.model,budget:work.budget,auto_repairs:work.auto_repairs,state}).select('*').single());
        return reply(await withSteps(row));
      }
      if(match[2]==='settings') {
        if(b.resume===true&&!['paused','error'].includes(work.state.stage))fail('WORK_PAUSED_OR_DONE');
        if(b.resume===true&&work.kind==='topics')fail('NEW_DISCOVERY_AUTHORIZATION_REQUIRED');
        if(b.resume===true&&canReassessEditorialPolicy(work))fail('EDITORIAL_REASSESSMENT_REQUIRED');
        const config=settings(b);
        if(b.revision_note!==undefined) fail('INVALID_FIELDS');
        const ok=await checked(db.rpc('nyra_update_work',{p_id:work.id,p_owner:owner,p_model:config.model,p_budget:config.budget,p_auto:config.auto_repairs,p_resume:b.resume===true}));
        if(!ok)fail('WORK_BUSY_OR_BUDGET_TOO_LOW');
        return reply(await withSteps(await getWork(work.id,owner)));
      }
      if(match[2]==='recover') {
        if(work.active_seq===null||now()-Date.parse(work.updated_at)<5*60000) fail('WORK_BUSY');
        // A crashed provider request may have billed. Keep its reservation and require explicit recovery.
        const state={...work.state,stage:'error',resume_stage:work.state.stage,error:'INTERRUPTED_COST_UNKNOWN'};
        await checked(db.rpc('nyra_finish_step',{p_id:work.id,p_owner:owner,p_seq:work.active_seq,p_state:state,p_cost:null,p_usage:null,p_error:'INTERRUPTED_COST_UNKNOWN'}));
        return reply(await withSteps(await getWork(work.id,owner)));
      }
      if(match[2]!=='step')fail('NOT_FOUND');
      if(b.seq!==work.seq) return reply(await withSteps(work)); // replay after a lost response is read-only
      if(terminal.has(work.state.stage))fail('WORK_PAUSED_OR_DONE');
      if(env.NYRA_ENABLED!=='true'||!env.OPENAI_API_KEY)fail('NYRA_NOT_CONFIGURED');
      if(work.active_seq!==null)fail('WORK_BUSY');
      const retryAfter=Number.isFinite(workerStartedAt)?workerCooldown(work.state.stage,now()-workerStartedAt):0;
      // This response precedes reservation, state mutation and provider entry.
      // It is the only response the client may automatically wait/re-admit.
      if(retryAfter) return reply({error:'WORKER_COOLDOWN_REQUIRED',retry_after_seconds:retryAfter,operation_started:false,cost_reserved:false,seq:work.seq},409);
      const stage=work.state.stage,reserve=stageEstimate(work.model,stage,work.state);
      const begin=await checked(db.rpc('nyra_begin_step',{p_id:work.id,p_owner:owner,p_seq:work.seq,p_stage:stage,p_reserve:reserve}));
      if(begin!=='OK')fail(begin);
      let accounting=null,providerStarted=false,definiteRejection=false,providerResponse;
      const metered=async(url,init)=>{
        providerStarted=true;
        const response=await fetcher(url,init);
        definiteRejection=[400,401,403,429].includes(response.status);
        if(response.ok){providerResponse=await response.clone().json();accounting=usageCost(work.model,providerResponse);}
        return response;
      };
      let state,error=null;
      try {
        const selectedEnv={...env,NYRA_MODEL:work.model};
        let result;
        if(stage==='proposals') {
          const allowed=await checked(db.rpc('website_rate_check',{p_bucket:'nyra-lab:'+owner+':proposals',p_limit:3}));
          if(!allowed)fail('RATE_LIMITED');
          result=await proposeTopics({env:selectedEnv,fetcher:metered,signal:req.signal,assignment:work.state.assignment,now});
        }
        else {
          let ticket;
          if(work.state.research?.ticket) {
            // Renew only a server-persisted, signature-verified packet after owner/MFA authorization.
            const packet=await unseal(work.state.research.ticket,env.OPENAI_API_KEY,owner,0,[...priorEditorialPolicies]);
            // Legacy packets omitted action provenance, while the managed DB
            // retained it. Hydrate only the same research identity after auth
            // and signature verification; never accept client-supplied logs.
            if(work.state.research.research_id!==packet.research_id)fail('RESEARCH_EXPIRED_OR_INVALID');
            const actions=packet.research_actions||researchActions(work.state.research.calls);
            ticket=await seal({...packet,research_actions:actions,prompt_version:PROMPT_VERSION,model:work.model,expires_at:now()+30*60000},env.OPENAI_API_KEY);
          }
          const payload=stage==='research'?{...work.state.assignment,research_focus:work.state.research_focus||'',...(ticket?{previous_ticket:ticket}:{})}:stage==='draft'?{ticket,editorial_feedback:work.state.feedback||'',revision_note:work.state.revision_note||'',...(work.state.previous_article?{previous_article:work.state.previous_article}:{})}:stage==='review'?{ticket,article:work.state.drafts.at(-1).article}:{ticket};
          const url=new URL(req.url);url.pathname=url.pathname.replace(/\/nyra-api.*$/,'/nyra-api/'+stage);
          const response=await createNyraHandler({db,env:selectedEnv,fetcher:metered,sourceFetcher,now})(new Request(url,{method:'POST',headers:req.headers,body:JSON.stringify(payload),signal:req.signal}));
          result=await response.json();if(!response.ok)fail(result.error||'SERVICE_UNAVAILABLE');
        }
        state=advanceState(work.state,stage,result,work.auto_repairs);
        if(stage==='proposals'&&!['complete','empty'].includes(result.status))error=result.status==='partial'?'PARTIAL_PROPOSALS':'NO_VERIFIED_PROPOSALS';
      } catch(e) {
        const known=['INVALID_PRESENTATION','PROVIDER_LIMIT','PROVIDER_TIMEOUT','PROVIDER_ERROR','PROVIDER_UNAVAILABLE','PROVIDER_CONFIGURATION','RATE_LIMITED','MODEL_INCOMPLETE','MODEL_REFUSED','INVALID_PROPOSALS','UNVERIFIED_CITATION','UNVERIFIED_EXCERPT','INVALID_REVIEW','RESEARCH_WITHOUT_SOURCES','RESEARCH_TOO_LARGE','RESEARCH_EXPIRED_OR_INVALID','STORAGE_UNAVAILABLE'];
        error=known.includes(e.message)?e.message:'SERVICE_UNAVAILABLE';
        state={...work.state,stage:'error',resume_stage:stage,error,...(stage==='proposals'&&e instanceof ProposalValidationError?{proposal_diagnostics:{discovery_policy:DISCOVERY_POLICY,issues:e.issues}}:{})};
      }
      const cost=accounting?.usd??(!providerStarted||definiteRejection?0:null);
      const finished=await checked(db.rpc('nyra_finish_step',{p_id:work.id,p_owner:owner,p_seq:work.seq,p_state:state,p_cost:cost,p_usage:accounting,p_error:error}));
      if(!finished)fail('STORAGE_UNAVAILABLE');
      return reply(await withSteps(await getWork(work.id,owner)));
    } catch(e) {
      const allowed=['NEW_DISCOVERY_AUTHORIZATION_REQUIRED','EDITORIAL_REASSESSMENT_REQUIRED','EDITORIAL_REASSESSMENT_UNAVAILABLE','IMAGE_RIGHTS_RECONFIRMATION_REQUIRED','WORK_BUSY_OR_IMPORTED','STALE_EDITORIAL_VERSION','INVALID_ARTICLE','UNVERIFIED_CITATION','UNVERIFIED_EXCERPT','ARTICLE_WITHOUT_CITATIONS','INVALID_PRESENTATION','INVALID_VERSION','STALE_PRESENTATION','IMPORTED_RESEARCH_REQUIRES_NEW_ASSIGNMENT','NYRA_NOT_CONFIGURED','NOT_FOUND','UNAUTHORIZED','INVALID_MODEL','INVALID_BUDGET','INVALID_FIELDS','INVALID_SELECTION','INVALID_JSON','PAYLOAD_TOO_LARGE','STORAGE_UNAVAILABLE','WORK_BUSY','WORK_BUSY_OR_BUDGET_TOO_LOW','BUDGET_EXCEEDED','STALE_STEP','WORK_PAUSED_OR_DONE'];
      const code=allowed.includes(e.message)?e.message:'SERVICE_UNAVAILABLE';
      return reply({error:code},code==='NOT_FOUND'?404:code==='UNAUTHORIZED'?401:code==='BUDGET_EXCEEDED'?409:code==='STORAGE_UNAVAILABLE'||code==='SERVICE_UNAVAILABLE'?503:400);
    }
  };
}
