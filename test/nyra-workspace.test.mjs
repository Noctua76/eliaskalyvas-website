import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fixture } from './fixture.mjs';
import { createWorkspaceHandler, advanceState, publicWork, workerCooldown, canReassessEditorialPolicy } from '../supabase/functions/nyra-api/lib/workspace.mjs';
import { usageCost, stageEstimate } from '../supabase/functions/nyra-api/lib/costs.mjs';
import { validateProposals } from '../supabase/functions/nyra-api/lib/proposals.mjs';
import { seal, unseal } from '../supabase/functions/nyra-api/lib/api.mjs';
import { PROMPT_VERSION } from '../supabase/functions/nyra-api/lib/instructions.mjs';
import {judged,shortlist,searchResults} from './proposal-fixture.mjs';
import {meeting,falseAvailability,directImpact,eligibilitySources,eligibilityData,searchResponse} from './fixtures/nyra-eligibility-cases.mjs';
import {parkingBorrowed,parkingMixedSource,openedTraining,generalClaimCases,sourceFor} from './fixtures/nyra-claim-cases.mjs';
import {fieldFailures,fieldParaphrases} from './fixtures/nyra-card-field-cases.mjs';
import {quantifiedFailures,quantifiedParaphrases} from './fixtures/nyra-quantified-cases.mjs';
import {outsideScope,scopeSources,scopeData} from './fixtures/nyra-editorial-scope.mjs';
test('negative editorial scope is rejected on direct selection before an article row or provider request exists',async()=>{
 const s=await setup([],{now:()=>Date.parse('2026-12-30T12:00:00Z')});try{
  const work=await s.create({kind:'topics'}),baseState=work.state;
  for(const topic of outsideScope)for(const policy of [undefined,'nyra-discovery-0.3','nyra-discovery-0.4']){
   const state={...baseState,stage:'selection',proposals:{...scopeData([topic]),status:'complete',discovery_policy:policy,sources:scopeSources([topic])}};
   await s.pg.query('update nyra_work set state=$1 where id=$2',[state,work.id]);
   const before=(await s.call('/work/'+work.id)).data;
   assert.equal((await s.create({selected_from:work.id,selected_index:0})).error,'INVALID_SELECTION');
   assert.equal((await s.pg.query("select count(*)::int as n from nyra_work where kind='article'")).rows[0].n,0);assert.equal(s.requests.length,0);
   const after=(await s.call('/work/'+work.id)).data;assert.deepEqual(after.state,before.state);assert.deepEqual(after.steps,before.steps);assert.equal(after.spent,before.spent);
  }
 }finally{await s.pg.close();}
});
const owner='dad84105-d898-4194-bbe1-721a2636e543', other='cad84105-d898-4194-bbe1-721a2636e543';
const source='https://arxiv.org/abs/2207.05221';
const token='header.'+Buffer.from(JSON.stringify({aal:'aal2'})).toString('base64url')+'.signature';
const assignment={topic:'AI and society',direction:'',language:'gr',format:'signal'};
const env={NYRA_ENABLED:'true',OPENAI_API_KEY:'not-real',NYRA_MODEL:'gpt-6-astra',ALLOWED_ORIGINS:'https://eliaskalyvas.gr'};
const report={id:'research',status:'completed',usage:{input_tokens:100,output_tokens:100},output:[{type:'web_search_call',id:'search',status:'completed',action:{type:'search',sources:[{url:source}]}},{type:'message',content:[{type:'output_text',text:'Source findings',annotations:[{type:'url_citation',url:source}]}]}]};
const article={title:'An article',summary:'Summary',thesis:'Thesis',original_contribution:'Contribution',counterargument:'Counterargument',paragraphs:[{text:'word '.repeat(600).trim(),source_urls:[source],evidence_ids:[]}],uncertainties:[],editor_note:'Note'};
const output=(value,id='output')=>({id,status:'completed',usage:{input_tokens:100,output_tokens:100},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]});
test('direct selection rejects wrong quantity relations, pending schedules and why-now-only contradictions before inserting an article',async()=>{
 const s=await setup([],{now:()=>Date.parse('2026-12-30T12:00:00Z')});try{
  const w=await s.create({kind:'topics'}),baseState=w.state;
  for(const {topic,sources}of quantifiedFailures){
   await s.pg.query('update nyra_work set state=$1 where id=$2',[{...baseState,stage:'selection',proposals:{...eligibilityData([topic],0),status:'complete',sources}},w.id]);
   assert.equal((await s.create({selected_from:w.id,selected_index:0})).error,'INVALID_SELECTION',topic.title);
   assert.equal((await s.pg.query("select count(*)::int as n from nyra_work where kind='article'")).rows[0].n,0);assert.equal(s.requests.length,0);
  }
  for(const {topic,sources}of quantifiedParaphrases){
   await s.pg.query('update nyra_work set state=$1 where id=$2',[{...baseState,stage:'selection',proposals:{...eligibilityData([topic],0),status:'complete',sources}},w.id]);
   const chosen=await s.create({selected_from:w.id,selected_index:0});assert.equal(chosen.state.stage,'research');assert.deepEqual(chosen.state.drafts,[]);assert.equal(s.requests.length,0);
  }
  const after=(await s.call('/work/'+w.id)).data;assert.equal(Number(after.spent),0);assert.equal(after.steps.length,0);
 }finally{await s.pg.close();}
});
test('direct selection rejects each contradictory card field before article insertion, even when the reader sentence is correct',async()=>{
 const s=await setup([],{now:()=>Date.parse('2026-12-30T12:00:00Z')});try{
  const w=await s.create({kind:'topics'}),baseState=w.state;
  for(const {topic,sources}of fieldFailures){
   await s.pg.query('update nyra_work set state=$1 where id=$2',[{...baseState,stage:'selection',proposals:{...eligibilityData([topic],0),status:'complete',sources}},w.id]);
   assert.equal((await s.create({selected_from:w.id,selected_index:0})).error,'INVALID_SELECTION',topic.title);
   assert.equal((await s.pg.query("select count(*)::int as n from nyra_work where kind='article'")).rows[0].n,0);assert.equal(s.requests.length,0);
  }
  for(const {topic,sources}of fieldParaphrases){
   await s.pg.query('update nyra_work set state=$1 where id=$2',[{...baseState,stage:'selection',proposals:{...eligibilityData([topic],0),status:'complete',sources}},w.id]);
   const chosen=await s.create({selected_from:w.id,selected_index:0});assert.equal(chosen.state.stage,'research');assert.deepEqual(chosen.state.drafts,[]);assert.equal(s.requests.length,0);
  }
  const after=(await s.call('/work/'+w.id)).data;assert.equal(Number(after.spent),0);assert.equal(after.steps.length,0);
 }finally{await s.pg.close();}
});
test('server applies the same claim binding to every policy, sector and timing before article insertion; no provider step runs',async()=>{
 const s=await setup([],{now:()=>Date.parse('2026-12-30T12:00:00Z')});try{
  const w=await s.create({kind:'topics'}),baseState=w.state;
  const badCases=[[parkingBorrowed,[parkingMixedSource]],[openedTraining,[sourceFor(conditionalImpactForTest())]]];
  function conditionalImpactForTest(){return {...openedTraining,title:'Αιτήσεις κατάρτισης: τι θα χρειαστεί πριν από την έγκριση;'};}
  for(const base of generalClaimCases){const wrong=structuredClone(base);wrong.reader_claim.audience='everyone';badCases.push([wrong,[sourceFor(base)]]);}
  for(const [bad,sources]of badCases)for(const policy of ['nyra-discovery-0.2','nyra-discovery-0.3',undefined]){
   await s.pg.query('update nyra_work set state=$1 where id=$2',[{...baseState,stage:'selection',proposals:{...eligibilityData([bad]),status:'complete',discovery_policy:policy,sources}},w.id]);
   assert.equal((await s.create({selected_from:w.id,selected_index:0})).error,'INVALID_SELECTION');assert.equal(s.requests.length,0);
  }
  assert.equal((await s.pg.query("select count(*)::int as n from nyra_work where kind='article'")).rows[0].n,0);
  for(const t of generalClaimCases){
   await s.pg.query('update nyra_work set state=$1 where id=$2',[{...baseState,stage:'selection',proposals:{...eligibilityData([t]),status:'complete',sources:[sourceFor(t)]}},w.id]);
   const chosen=await s.create({selected_from:w.id,selected_index:0});assert.equal(chosen.state.stage,'research');assert.equal(chosen.state.drafts.length,0);assert.equal(s.requests.length,0);
  }
  const after=(await s.call('/work/'+w.id)).data;assert.equal(Number(after.spent),0);assert.equal(after.steps.length,0);
 }finally{await s.pg.close();}
});
test('audited eligibility failures persist no selected article and cannot bypass the UI through a direct request',async()=>{
 const result=searchResponse(eligibilityData([meeting,falseAvailability,directImpact],0));
 const s=await setup([result],{now:()=>Date.parse('2026-12-30T12:00:00Z')});try{
  let w=await s.create({kind:'topics'});w=(await s.call('/work/'+w.id+'/step',{seq:0})).data;
  assert.equal(w.state.proposals.topics.length,1);assert.equal(w.state.proposals.recommendation,null);assert.equal(w.state.proposals.rejected.length,2);assert.equal(w.state.drafts.length,0);assert.equal(s.requests.length,1);
  assert.equal(Number(w.steps[0].cost),usageCost('gpt-6.1-sol',result).usd);
  const cost=w.spent,steps=JSON.stringify(w.steps);
  // Simulate an older/stale stored shortlist. Selection rechecks server-side
  // source evidence rather than accepting a client receipt or model verdict.
  for(const bad of [meeting,falseAvailability]){
   const state={...w.state,proposals:{...w.state.proposals,topics:[bad],sources:eligibilitySources,recommendation:{topic_index:0,reason:'Positive model verdict'}}};
   await s.pg.query('update nyra_work set state=$1 where id=$2',[state,w.id]);
   assert.equal((await s.create({selected_from:w.id,selected_index:0})).error,'INVALID_SELECTION');
  }
  const after=(await s.call('/work/'+w.id)).data;assert.equal(after.spent,cost);assert.equal(JSON.stringify(after.steps),steps);assert.equal(s.requests.length,1);
  assert.equal((await s.pg.query("select count(*)::int as n from nyra_work where kind='article'")).rows[0].n,0);
 }finally{await s.pg.close();}
});
async function setup(outputs=[],handlerOptions={}) {
 const f=await fixture();
 await f.pg.exec(await readFile(new URL('../supabase/migrations/20261022073258_nyra_persistent_editorial_workspace.sql',import.meta.url),'utf8'));
 await f.pg.exec(await readFile(new URL('../supabase/migrations/20261022082003_nyra_article_presentation.sql',import.meta.url),'utf8'));
 await f.pg.exec(`insert into auth.users(id) values ('${owner}'),('${other}');insert into website_owners(user_id) values('${owner}'),('${other}');`);
 f.users.set(token,{id:owner});
 const requests=[];
 const makeHandler=extra=>createWorkspaceHandler({db:f.db,env,sourceFetcher:async()=>new Response('Source content '.repeat(100),{headers:{'content-type':'text/plain'}}),fetcher:async(url,init)=>{requests.push(JSON.parse(init.body));const r=outputs.shift();if(r instanceof Error)throw r;return r instanceof Response?r:Response.json(r);},...handlerOptions,...extra});
 let handler=makeHandler({});
 const call=async(path,body,headers={})=>{const response=await handler(new Request('https://example.supabase.co/functions/v1/nyra-api'+path,{method:body===undefined?'GET':'POST',headers:{Origin:'https://eliaskalyvas.gr',Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},body:body===undefined?undefined:JSON.stringify(body)}));return {status:response.status,data:await response.json()};};
 const create=async(extra={})=>(await call('/work',{...assignment,model:'gpt-6.1-sol',budget:3,auto_repairs:false,...extra})).data;
 return {...f,requests,call,create,rotateWorker:start=>{handler=makeHandler({workerStartedAt:start});}};
}
test('hosted worker admission includes the full stage timeout and finalization margin',()=>{
 assert.equal(workerCooldown('draft',24999),0);assert.equal(workerCooldown('draft',25000),130);
 assert.equal(workerCooldown('research',29999),0);assert.equal(workerCooldown('research',30000),125);
 assert.equal(workerCooldown('review',44999),0);assert.equal(workerCooldown('review',45000),110);
 assert.equal(workerCooldown('evidence',109999),0);assert.equal(workerCooldown('evidence',110000),45);
 assert.equal(workerCooldown('draft',151000),5);assert.equal(workerCooldown('draft',-100),0);
});
test('worker cooldown precedes any reservation; fresh-isolate continuation preserves sequence and costs',async()=>{
 const started=Date.now();let clock=started;
 const s=await setup([report,output(article)],{workerStartedAt:started,now:()=>clock});try{
  let w=await s.create();w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
  clock+=71000;w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
  const before=structuredClone(w),denied=await s.call('/work/'+w.id+'/step',{seq:w.seq});
  assert.equal(denied.status,409);assert.equal(denied.data.operation_started,false);assert.equal(denied.data.cost_reserved,false);assert.equal(s.requests.length,1);
  const after=(await s.call('/work/'+w.id)).data;
  assert.equal(after.seq,before.seq);assert.equal(after.spent,before.spent);assert.equal(after.steps.length,before.steps.length);assert.equal(after.active_seq,null);
  s.rotateWorker(clock);w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
  assert.equal(w.state.stage,'review');assert.equal(s.requests.length,2);
  // An old/stale sequence is read-only even on an exhausted worker.
  clock+=150000;assert.equal((await s.call('/work/'+w.id+'/step',{seq:0})).data.seq,w.seq);assert.equal(s.requests.length,2);
 }finally{await s.pg.close();}
});
test('costs count cached reads/writes, output (already includes reasoning) and tools once',()=>{
 const c=usageCost('gpt-6-astra',{usage:{input_tokens:10000,input_tokens_details:{cached_tokens:2000,cache_write_tokens:3000},output_tokens:1000,output_tokens_details:{reasoning_tokens:400}},output:[{type:'web_search_call'}]});
 assert.equal(c.usd,.1495);assert.equal(c.reasoning_tokens,400);
 assert.equal(usageCost('gpt-6-astra',{}),null);
 assert.ok(stageEstimate('gpt-6-astra','research',{})>stageEstimate('gpt-6.1-sol','research',{}));
});
test('workspace isolates owners, denies old paid endpoints, persists history and validates settings',async()=>{
 const s=await setup();try{
 assert.equal((await s.call('/research',assignment)).status,404);
 assert.equal((await s.call('/work',{...assignment,model:'injected',budget:3,auto_repairs:false})).data.error,'INVALID_MODEL');
 const w=await s.create();assert.ok(w.id);assert.equal(w.state.stage,'research');assert.equal(w.owner_id,undefined);
 assert.equal((await s.call('/work')).data.work.length,1);
 s.users.set(token,{id:other});assert.equal((await s.call('/work/'+w.id)).status,404);
 s.users.set(token,{id:owner});assert.equal((await s.call('/work/'+w.id)).data.title,assignment.topic);
 assert.equal((await s.call('/work',undefined,{Authorization:''})).status,401);
 assert.equal((await s.call('/work',undefined,{Origin:'https://evil.test'})).status,403);
 }finally{await s.pg.close();}
});
test('topic previews return one source-bound Commons image per supported topic without a billable step',async()=>{
 const articleSource='https://support.claude.com/en/articles/19289096-removing-a-fraud-prevention-test-from-claude?utm_source=preview';
 const hearingSource='https://apnews.com/article/ai-congress-hearing-amodei-zuckerberg-altman-musk-democrats-b4fd384c4003a33f806ebacef25f53f0';
 const receipts=[];
 const s=await setup([], {sourceFetcher:async(rawURL,request)=>{
  const url=new URL(rawURL),title=url.searchParams.get('titles');
  receipts.push({origin:url.origin,path:url.pathname,thumbnail:url.searchParams.get('iiurlwidth'),title});
  assert.equal(request.credentials,'omit');
  assert.equal(request.redirect,'error');
  return Response.json({query:{pages:{1:{ns:6,title,imageinfo:[{
   url:'https://upload.wikimedia.org/wikipedia/commons/'+encodeURIComponent(title),
   thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/'+encodeURIComponent(title),
   sha1:'a'.repeat(40),width:1200,height:800,
  }]}}}});
 }});
 try {
  const w=await s.create({kind:'topics'});
  const state={...w.state,stage:'selection',proposals:{status:'complete',topics:[
   {title:'Claude preview',source_urls:[articleSource]},
   {title:'No matching visual',source_urls:[articleSource.replace('19289096','1')]},
   {title:'Congress preview',source_urls:[hearingSource]},
  ]}};
  await s.pg.query('update nyra_work set state=$1 where id=$2',[JSON.stringify(state),w.id]);
  const path='/work/'+w.id;
  const before=await s.call(path);
  assert.equal((await s.call(path+'/topic-images',undefined,{Authorization:''})).status,401);
  s.users.set(token,{id:other});
  assert.equal((await s.call(path+'/topic-images')).status,404);
  s.users.set(token,{id:owner});
  assert.equal((await s.call(path+'/topic-images',{})).status,404);
  assert.equal(receipts.length,0);
  const result=await s.call(path+'/topic-images');
  assert.equal(result.status,200);
  assert.deepEqual(result.data.images.map(image=>image?.alt??null),['File:Claude AI logo.png',null,'File:United States Capitol - west front edit.jpg']);
  assert(result.data.images[0].src.startsWith('https://thumb.wikimedia.org/wikipedia/commons/thumb/'));
  assert.deepEqual(receipts.map(r=>[r.origin,r.path,r.thumbnail]),Array(2).fill(['https://commons.wikimedia.org','/w/api.php','640']));
  const manual=await s.call(path+'/topic-images?'+new URLSearchParams({topic:'1',file:'https://commons.wikimedia.org/wiki/File:Alternative.jpg'}));
  assert.equal(manual.data.image.alt,'File:Alternative.jpg');
  assert.equal((await s.call(path+'/topic-images?'+new URLSearchParams({topic:'1',file:'https://example.org/Alternative.jpg'}))).status,400);
  assert.equal(receipts.length,3);
  assert.deepEqual(await s.call(path),before);
  assert.equal(s.requests.length,0);
  assert.equal((await s.call('/work')).data.work.length,1);
 } finally { await s.pg.close(); }
});
test('initial article images resolve saved Commons citations for the Owner without touching history or the meter',async()=>{
 const imageNames=['Thinker','Server room','Duck rabbit'];
 const fileURL=name=>'https://commons.wikimedia.org/wiki/File:'+name.replaceAll(' ','_')+'.jpg';
 const metadataTitles=[];
 const s=await setup([], {sourceFetcher:async(rawURL,request)=>{
  const url=new URL(rawURL);
  assert.equal(url.origin,'https://commons.wikimedia.org');
  assert.equal(url.pathname,'/w/api.php');
  assert.equal(request.redirect,'error');
  const title=url.searchParams.get('titles');
  metadataTitles.push(title);
  return Response.json({query:{pages:{1:{ns:6,title,imageinfo:[{url:'https://upload.wikimedia.org/wikipedia/commons/'+encodeURIComponent(title),sha1:'a'.repeat(40),width:1200,height:800}]}}}});
 }});
 try {
  const w=await s.create();
  const research={prompt_version:'nyra-core-0.8',research_id:'initial-research',report:fileURL('Prose only'),
   sources:[...imageNames,'Uncited','Search only'].map(name=>({url:fileURL(name),access:name==='Search only'?'search_result':'cited_by_research'})),
   annotations:[...imageNames,'Search only','Citation only'].map(name=>({url:fileURL(name)})),
   image_search:{candidates:[]}};
  const state={...w.state,stage:'done',drafts:[{run:{id:'draft-one'},article,research},{run:{id:'draft-two'},article,research:{...research,annotations:[{url:fileURL('Uncited')}]}}]};
  await s.pg.query('update nyra_work set state=$1 where id=$2',[JSON.stringify(state),w.id]);
  const workPath='/work/'+w.id;
  const before=(await s.call(workPath)).data;
  assert.equal(before.can_restore_initial_images,true);
  assert.equal((await s.call(workPath+'/initial-images',{}, {Authorization:''})).status,401);
  s.users.set(token,{id:other});
  assert.equal((await s.call(workPath+'/initial-images',{})).status,404);
  s.users.set(token,{id:owner});
  assert.deepEqual(metadataTitles,[]);
  const restored=await s.call(workPath+'/initial-images',{url:'https://example.org/untrusted.jpg'});
  assert.equal(restored.status,200);
  assert.deepEqual(metadataTitles,imageNames.map(name=>'File:'+name+'.jpg'));
  assert.equal(restored.data.image_search.returned,3);
  for(const candidate of restored.data.image_search.candidates){
   assert.equal(candidate.citation_research_id,'initial-research');
   assert.equal(candidate.search_call_id,undefined);
   assert.equal(candidate.rights_status,'UNVERIFIED');
   assert.equal(candidate.file_verified,false);
  }
  assert.deepEqual((await s.call(workPath)).data,before);
  assert.equal(s.requests.length,0);
 } finally { await s.pg.close(); }
});
test('budget and row locking stop calls before billing, duplicates never charge twice',async()=>{
 const s=await setup([report]);try{
 const low=await s.create({budget:.1,model:'gpt-6-astra'});
 assert.equal((await s.call('/work/'+low.id+'/step',{seq:0})).data.error,'BUDGET_EXCEEDED');assert.equal(s.requests.length,0);
 const w=await s.create();
 assert.equal((await s.db.rpc('nyra_begin_step',{p_id:w.id,p_owner:owner,p_seq:0,p_stage:'research',p_reserve:.5})).data,'OK');
 assert.equal((await s.call('/work/'+w.id+'/step',{seq:0})).data.error,'WORK_BUSY');assert.equal(s.requests.length,0);
 const ready=await s.create();const r=(await s.call('/work/'+ready.id+'/step',{seq:0})).data;
 assert.equal(r.state.stage,'evidence');assert.equal(r.state.research.ticket,undefined);assert.equal(s.requests[0].model,'gpt-6.1-sol');assert.equal(r.steps.length,1);
 const again=(await s.call('/work/'+ready.id+'/step',{seq:0})).data;assert.equal(again.seq,1);assert.equal(s.requests.length,1);
 }finally{await s.pg.close();}
});
test('history contains source captures and drafts; manual repairs pause and model switching works',async()=>{
 const review={checks:{clarity:true,coherence:true,editorial_contribution:true,counterargument:true,evidence:false},needs_research:true,issues:['Missing support'],revision_instructions:'Research source',research_questions:'Find context'};
 const s=await setup([report,output(article,'draft'),output(review,'review')]);try{
 let w=await s.create();for(let i=0;i<4;i++)w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
 assert.equal(w.state.stage,'paused');assert.equal(w.state.drafts.length,1);assert.ok(w.state.research.source_records[0].excerpts.length);
 const loaded=(await s.call('/work/'+w.id)).data;assert.equal(loaded.state.drafts[0].automatic_review.passed,false);
 w=(await s.call('/work/'+w.id+'/settings',{model:'gpt-6-astra',budget:5,auto_repairs:false,resume:true})).data;
 assert.equal(w.model,'gpt-6-astra');assert.equal(w.state.stage,'research');
 const revised=(await s.call('/work/'+w.id+'/revision',{revision_note:'Make the reasoning clearer',version:0})).data;
 assert.equal(revised.state.stage,'draft');assert.equal(revised.state.revision_of.id,w.id);
 }finally{await s.pg.close();}
});
test('unknown provider charges retain reservations and stop until explicit continuation',async()=>{
 const s=await setup([new Error('network lost')]);try{
 const w=await s.create();const r=(await s.call('/work/'+w.id+'/step',{seq:0})).data;
 assert.equal(r.state.stage,'error');assert.equal(r.steps[0].status,'unknown_cost');assert.ok(Number(r.spent)>0);
 assert.equal((await s.call('/work/'+w.id+'/step',{seq:1})).data.error,'WORK_PAUSED_OR_DONE');assert.equal(s.requests.length,1);
 }finally{await s.pg.close();}
});
test('three current proposals require explicit owner selection before any article call',async()=>{
 const topics=[0,1,2].map(i=>({what_happened:'Synthetic actual event '+i,reader_importance:'Reader consequence',publication_date:'2026-12-28',event_key:'event '+i,discovery_window:'7_days',title:'Topic '+i,sector:['economy','politics','work'][i],why_now:'A dated development',event_date:'2026-12-28',central_question:'Who decides?',provisional_thesis:'A position',original_angle:'A consequence',counterargument:'A challenge',format:'signal',source_urls:[source+'?event='+i]}));
 const proposalOutput=output(shortlist(topics,{topic_index:1,reason:'Editorial reader value'}));proposalOutput.output.unshift({...report.output[0],action:{type:'search',sources:topics.map(t=>({url:t.source_urls[0]}))},results:searchResults(topics.map(t=>({url:t.source_urls[0]})))});
 const s=await setup([proposalOutput],{now:()=>Date.parse('2026-12-29T12:00:00Z')});try{
 let w=await s.create({kind:'topics'});w=(await s.call('/work/'+w.id+'/step',{seq:0})).data;
 assert.equal((await s.call('/work/'+w.id+'/settings',{model:'gpt-6.1-sol',budget:3,auto_repairs:true,resume:true})).data.error,'WORK_PAUSED_OR_DONE');
 assert.equal(w.state.stage,'selection');assert.equal(w.state.drafts.length,0);assert.equal(s.requests.length,1);
 assert.equal((await s.call('/work/'+w.id+'/step',{seq:1})).data.error,'WORK_PAUSED_OR_DONE');
 const chosen=await s.create({selected_from:w.id,selected_index:1});assert.equal(chosen.title,w.state.proposals.topics[1].title);assert.equal(chosen.state.approval.index,1);assert.equal(chosen.state.stage,'research');assert.equal(s.requests.length,1);
 assert.throws(()=>validateProposals({topics:topics.map(t=>({...t,source_urls:['https://invented.test']}))},[{url:source}]));
 }finally{await s.pg.close();}
});
test('RLS and grants block all direct client reads and RPC writes',async()=>{
 const s=await setup();try{
 await s.pg.exec('set role anon');await assert.rejects(s.pg.query('select * from nyra_work'));await s.pg.exec('reset role;set role authenticated');await assert.rejects(s.pg.query('select * from nyra_steps'));
 await assert.rejects(s.pg.query(`select nyra_begin_step('${owner}','${owner}',0,'research',1)`));await s.pg.exec('reset role');
 }finally{await s.pg.close();}
});
test('repair cap terminates after two cycles and public history strips nested tickets',()=>{
 const state={cycle:2,drafts:[{article:{},research:{ticket:'secret'}}]};const review={passed:false,issues:['gap']};
 assert.equal(advanceState(state,'review',review,true).stage,'done');
 assert.equal(publicWork({model:'gpt-6.1-sol',state:{stage:'done',...state}}).state.drafts[0].research.ticket,undefined);
});
test('old exports can be imported without billing; fake evidence and executable links are rejected',async()=>{
 const s=await setup();try{
 const draft={assignment,article,sources:[{url:source,title:'Original reference'}],run:{model:'gpt-6-astra'},research:{ticket:'untrusted',report:'Historical report'}};
 const imported=(await s.call('/import',{export:{drafts:[draft]},model:'gpt-6.1-sol',budget:3,auto_repairs:false})).data;
 assert.equal(imported.state.imported,true);assert.equal(imported.state.drafts.length,1);assert.equal(imported.state.drafts[0].research.ticket,undefined);assert.equal(imported.state.drafts[0].automatic_review,null);assert.equal(s.requests.length,0);
 assert.equal((await s.call('/work/'+imported.id+'/revision',{revision_note:'revise',version:0})).data.error,'IMPORTED_RESEARCH_REQUIRES_NEW_ASSIGNMENT');
 const bad=structuredClone(draft);bad.sources=[{url:'javascript:alert(1)'}];bad.article.paragraphs[0].source_urls=['javascript:alert(1)'];
 assert.notEqual((await s.call('/import',{export:{drafts:[bad]},model:'gpt-6.1-sol',budget:3,auto_repairs:false})).status,200);
 }finally{await s.pg.close();}
});
test('changing model after saved research renews its signed packet without rerunning research',async()=>{
 const s=await setup([report,output(article,'new-model-draft')]);try{
 let w=await s.create();w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
 w=(await s.call('/work/'+w.id+'/settings',{model:'gpt-6-astra',budget:5,auto_repairs:false,resume:false})).data;
 w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
 w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
 assert.equal(w.state.stage,'review');assert.equal(w.state.drafts[0].run.model,'gpt-6-astra');assert.equal(s.requests.length,2);
 assert.equal(s.requests[0].model,'gpt-6.1-sol');assert.equal(s.requests[1].model,'gpt-6-astra');
 }finally{await s.pg.close();}
});
test('legacy action hydration is restricted to the same authenticated and signature-verified research identity',async()=>{
 const s=await setup([report,output(article),report]);try{
  let w=await s.create();w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
  const {data:stored}=await s.db.from('nyra_work').select('*').eq('id',w.id).maybeSingle();
  const packet=await unseal(stored.state.research.ticket,env.OPENAI_API_KEY,owner);
  delete packet.research_actions;
  stored.state.research.ticket=await seal(packet,env.OPENAI_API_KEY);
  await s.db.from('nyra_work').update({state:stored.state}).eq('id',w.id);
  w=(await s.call('/work/'+w.id+'/step',{seq:w.seq,research_actions:[{id:'forged'}]})).data;
  w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
  assert.equal(JSON.parse(s.requests[1].input).research_actions[0].id,'search');
  const bad=await s.create();const researched=(await s.call('/work/'+bad.id+'/step',{seq:0})).data;
  const {data:badStored}=await s.db.from('nyra_work').select('*').eq('id',bad.id).maybeSingle();
  badStored.state.research.research_id='another-research';
  await s.db.from('nyra_work').update({state:badStored.state}).eq('id',bad.id);
  const denied=(await s.call('/work/'+bad.id+'/step',{seq:researched.seq})).data;
  assert.equal(denied.state.error,'RESEARCH_EXPIRED_OR_INVALID');assert.equal(s.requests.length,3);assert.equal(Number(denied.steps.at(-1).cost),0);
 }finally{await s.pg.close();}
});
test('owner can save presentation without a paid call; metadata persists per selected article version',async()=>{
 const s=await setup([report,output(article,'draft-for-metadata')]);try{
 let w=await s.create();for(let i=0;i<3;i++)w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
 const beforeCalls=s.requests.length,beforeSpent=w.spent;
 const p={...w.state.drafts[0].presentation,tags:['Οικονομία'],hashtags:['#Οικονομία','#Startups','#ΤεχνητήΝοημοσύνη'],share_text:'A new sharing introduction'};
 w=(await s.call('/work/'+w.id+'/presentation',{version:0,expected_revision:0,presentation:p})).data;
 assert.equal(w.state.drafts[0].presentation.revision,1);assert.equal(w.state.drafts[0].presentation.share_text,p.share_text);assert.equal(s.requests.length,beforeCalls);assert.equal(w.spent,beforeSpent);
 assert.equal((await s.call('/work/'+w.id+'/presentation',{version:0,expected_revision:0,presentation:p})).data.error,'STALE_PRESENTATION');
 assert.equal((await s.call('/work/'+w.id)).data.state.drafts[0].presentation.share_text,p.share_text);
 }finally{await s.pg.close();}
});

// A legacy, failed review must not silently resume its obsolete research plan.
async function pausedLegacyDraft() {
 const outputs=[new Error('lost provider response'),report];
 const s=await setup(outputs);
 let w=await s.create();w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
 w=(await s.call('/work/'+w.id+'/settings',{model:w.model,budget:3,auto_repairs:false,resume:true})).data;
 for(let i=0;i<2;i++)w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
 const evidenceId=w.state.research.source_records[0].excerpts[0].id;
 const supported={...article,paragraphs:[{...article.paragraphs[0],evidence_ids:[evidenceId]}]};
 const failed={checks:{clarity:true,coherence:true,editorial_contribution:true,counterargument:true,evidence:false},needs_research:true,issues:['General correction-history check requested'],revision_instructions:'Check all versions',research_questions:'Search again'};
 outputs.push(output(supported,'saved-draft'),output(failed,'legacy-review'));
 for(let i=0;i<2;i++)w=(await s.call('/work/'+w.id+'/step',{seq:w.seq})).data;
 const row=(await s.db.from('nyra_work').select('*').eq('id',w.id).single()).data;
 row.state.cycle=2; // The live first essay has already consumed its two repair cycles.
 const packet=await unseal(row.state.research.ticket,env.OPENAI_API_KEY,owner,0);
 const ticket=await seal({...packet,prompt_version:'nyra-core-0.9'},env.OPENAI_API_KEY);
 row.state.research.ticket=ticket;row.state.drafts[0].research.ticket=ticket;
 row.state.drafts[0].automatic_review.run.prompt_version='nyra-core-0.9';
 for(const review of [...row.state.reviews,...row.state.drafts[0].review_history])review.run.prompt_version='nyra-core-0.9';
 await s.db.from('nyra_work').update({state:row.state}).eq('id',w.id);
 w=(await s.call('/work/'+w.id)).data;
 return {...s,outputs,work:w,reassessment:{seq:w.seq,draft_id:'saved-draft',prompt_version:PROMPT_VERSION}};
}
test('policy reassessment reviews the same saved draft once, preserving unknown costs, versions, history and repair cap',async()=>{
 const s=await pausedLegacyDraft();try{
  const before=s.work,requests=s.requests.length;
  assert.equal(before.can_reassess_editorial_policy,true);assert.equal(before.steps[0].status,'unknown_cost');
  const resume=await s.call('/work/'+before.id+'/settings',{model:before.model,budget:3,auto_repairs:false,resume:true});
  assert.equal(resume.data.error,'EDITORIAL_REASSESSMENT_REQUIRED');assert.equal(s.requests.length,requests);
  const queued=(await s.call('/work/'+before.id+'/reassess',s.reassessment)).data;
  assert.equal(queued.id,before.id);assert.equal(queued.state.stage,'review');assert.equal(queued.seq,before.seq);assert.equal(queued.spent,before.spent);assert.equal(queued.active_seq,null);
  assert.deepEqual(queued.steps,before.steps);assert.deepEqual(queued.state.drafts,before.state.drafts);assert.deepEqual(queued.state.reviews,before.state.reviews);assert.equal(queued.state.cycle,2);assert.equal(s.requests.length,requests);
  assert.equal(queued.state.policy_reassessments.length,1);assert.equal(queued.can_reassess_editorial_policy,false);
  s.outputs.push(output({checks:{clarity:true,coherence:true,editorial_contribution:true,counterargument:true,evidence:true},needs_research:false,issues:[],revision_instructions:'',research_questions:''},'new-policy-review'));
  const done=(await s.call('/work/'+before.id+'/step',{seq:queued.seq})).data;
  assert.equal(done.state.stage,'done');assert.equal(done.state.cycle,2);assert.equal(done.state.drafts.length,1);
  assert.equal(done.state.drafts[0].automatic_review.passed,true);assert.equal(done.state.drafts[0].automatic_review.approval,'human_required');assert.equal(done.state.drafts[0].automatic_review.publishing,false);
  assert.deepEqual(done.state.drafts[0].article.paragraphs,before.state.drafts[0].article.paragraphs);
  assert.deepEqual(done.steps[0],before.steps[0]);assert.deepEqual(done.steps.slice(0,-1),before.steps);
  assert.equal(done.state.reviews.length,before.state.reviews.length+1);assert.deepEqual(done.state.reviews[0],before.state.reviews[0]);
  assert.equal(s.requests.length,requests+1);assert.equal(JSON.parse(s.requests.at(-1).input).task,'review_article');assert.equal(s.requests.at(-1).tools,undefined);
  assert.equal((await s.call('/work/'+before.id+'/step',{seq:queued.seq})).data.seq,done.seq);
  assert.equal((await s.call('/work/'+before.id+'/reassess',{...s.reassessment,seq:done.seq})).data.error,'EDITORIAL_REASSESSMENT_UNAVAILABLE');assert.equal(s.requests.length,requests+1);
 }finally{await s.pg.close();}
});
test('same-work reassessment rejects stale/version-substituted/foreign requests and concurrent duplicate admission',async()=>{
 const s=await pausedLegacyDraft();try{
  const w=s.work,path='/work/'+w.id+'/reassess',before=s.requests.length;
  for(const payload of [{...s.reassessment,seq:w.seq-1},{...s.reassessment,draft_id:'another-draft'},{...s.reassessment,prompt_version:'nyra-core-0.8'}])assert.equal((await s.call(path,payload)).data.error,'STALE_EDITORIAL_VERSION');
  assert.equal((await s.call(path,s.reassessment,{Authorization:''})).status,401);
  assert.equal((await s.call(path,s.reassessment,{Origin:'https://evil.test'})).status,403);
  s.users.set(token,{id:other});assert.equal((await s.call(path,s.reassessment)).status,404);s.users.set(token,{id:owner});
  const results=await Promise.all([s.call(path,s.reassessment),s.call(path,s.reassessment)]);
  assert.equal(results.filter(r=>r.status===200).length,1);assert.equal(s.requests.length,before);
  const after=(await s.call('/work/'+w.id)).data;assert.equal(after.state.policy_reassessments.length,1);assert.deepEqual(after.steps,w.steps);
 }finally{await s.pg.close();}
});
test('a requeued policy review still needs budget admission and never replays an unknown provider result',async()=>{
 const s=await pausedLegacyDraft();try{
  const w=s.work,before=s.requests.length;
  await s.call('/work/'+w.id+'/settings',{model:w.model,budget:Number(w.spent),auto_repairs:false,resume:false});
  const queued=(await s.call('/work/'+w.id+'/reassess',s.reassessment)).data;
  assert.equal((await s.call('/work/'+w.id+'/step',{seq:queued.seq})).data.error,'BUDGET_EXCEEDED');
  let after=(await s.call('/work/'+w.id)).data;assert.equal(after.seq,w.seq);assert.equal(after.spent,w.spent);assert.deepEqual(after.steps,w.steps);assert.equal(s.requests.length,before);
  await s.call('/work/'+w.id+'/settings',{model:w.model,budget:3,auto_repairs:false,resume:false});
  s.outputs.push(new Error('review response lost'));
  after=(await s.call('/work/'+w.id+'/step',{seq:queued.seq})).data;
  assert.equal(after.state.stage,'error');assert.equal(after.steps.at(-1).status,'unknown_cost');
  const reserved=after.spent;
  assert.equal((await s.call('/work/'+w.id+'/reassess',{...s.reassessment,seq:after.seq})).data.error,'EDITORIAL_REASSESSMENT_UNAVAILABLE');
  assert.equal((await s.call('/work/'+w.id+'/step',{seq:queued.seq})).data.spent,reserved);assert.equal(s.requests.length,before+1);
 }finally{await s.pg.close();}
});
test('policy reassessment is unavailable for accepted, current-policy, imported, mismatched-research or already reassessed drafts',()=>{
 const draft={run:{id:'draft',research_id:'research'},automatic_review:{passed:false,run:{prompt_version:'nyra-core-0.8',research_id:'research'}}};
 const work={active_seq:null,state:{stage:'paused',research:{research_id:'research'},drafts:[draft]}};
 assert.equal(canReassessEditorialPolicy(work),true);
 const changes=[w=>{w.active_seq=4;},w=>{w.state.imported=true;},w=>{w.state.stage='error';},w=>{w.state.drafts[0].automatic_review.passed=true;},w=>{w.state.drafts[0].automatic_review.run.prompt_version=PROMPT_VERSION;},w=>{w.state.research.research_id='different';},w=>{w.state.policy_reassessments=[{to_prompt:PROMPT_VERSION,draft_id:'draft'}];}];
 for(const change of changes){const changed=structuredClone(work);change(changed);assert.equal(canReassessEditorialPolicy(changed),false);}
});

test('partial proposals persist usable candidates, real costs and failure diagnostics, with no paid replay',async()=>{
 const topics=[0,1,2].map(i=>({title:'Candidate '+i,sector:'work',what_happened:'A separate event '+i,reader_importance:'A reader consequence',why_now:'Current decision',event_date:'2026-12-28',publication_date:'2026-12-28',event_key:'event '+i,discovery_window:'7_days',central_question:'Who decides?',provisional_thesis:'Thesis',original_angle:'Angle',counterargument:'Counterview',format:'signal',source_urls:[source+'?event='+i]}));
 const validSources=topics.map(t=>({url:t.source_urls[0]}));topics[2].source_urls=['https://fabricated.example/unsupported'];
 const response=output(shortlist(topics,{topic_index:0,reason:'Editorial merit'}));
 response.output.unshift({type:'web_search_call',id:'search',status:'completed',action:{type:'search',sources:validSources},results:searchResults(validSources)});
 const s=await setup([response],{now:()=>Date.parse('2026-12-29T12:00:00Z')});try{
  let w=await s.create({kind:'topics'});w=(await s.call('/work/'+w.id+'/step',{seq:0})).data;
  assert.equal(w.state.stage,'selection');assert.equal(w.state.proposals.status,'partial');assert.equal(w.state.proposals.topics.length,2);
  assert.equal(w.steps[0].status,'failed');assert.equal(w.steps[0].error,'PARTIAL_PROPOSALS');assert.equal(Number(w.steps[0].cost),usageCost('gpt-6.1-sol',response).usd);assert.equal(w.active_seq,null);
  assert.equal((await s.call('/work/'+w.id+'/step',{seq:0})).data.seq,1);assert.equal(s.requests.length,1);
  assert.equal((await s.call('/work/'+w.id+'/step',{seq:1})).data.error,'WORK_PAUSED_OR_DONE');
  assert.equal((await s.create({selected_from:w.id,selected_index:2})).error,'INVALID_SELECTION');
  const selected=await s.create({selected_from:w.id,selected_index:0});assert.equal(selected.state.stage,'research');assert.equal(s.requests.length,1);
  assert.equal((await s.call('/work/'+w.id)).data.state.proposals.rejected[0].reason,'UNVERIFIED_CITATION');
 }finally{await s.pg.close();}
});
test('a failed discovery cannot be resumed through generic settings or silently charged again',async()=>{
 const s=await setup([new Error('lost provider result')]);try{
  let w=await s.create({kind:'topics'});w=(await s.call('/work/'+w.id+'/step',{seq:0})).data;
  const before=JSON.stringify(w.steps),spent=w.spent;
  assert.equal((await s.call('/work/'+w.id+'/settings',{model:'gpt-6.1-sol',budget:3,auto_repairs:false,resume:true})).data.error,'NEW_DISCOVERY_AUTHORIZATION_REQUIRED');
  const after=(await s.call('/work/'+w.id)).data;assert.equal(after.spent,spent);assert.equal(JSON.stringify(after.steps),before);assert.equal(s.requests.length,1);
 }finally{await s.pg.close();}
});

test('one to three editorially qualified topics persist as complete without starting an article or replaying discovery',async()=>{
 for(const count of [1,2,3]){
  const topics=Array.from({length:count},(_,i)=>judged({title:'A supported new public decision '+i,sector:'work',what_happened:'An institution enacted a distinct rule '+i,reader_importance:'A real reader consequence',why_now:'Implementation begins now',event_date:'2026-12-28',publication_date:'2026-12-28',event_key:'decision '+i,discovery_window:'7_days',central_question:'Who can appeal?',provisional_thesis:'Appeal rights matter',original_angle:'Practical effects',counterargument:'Compliance cost',format:'signal',source_urls:[source+'?event='+i]}));
  const result=output(shortlist(topics,{topic_index:0,reason:'The strongest reader consequence'}));result.output.unshift({type:'web_search_call',id:'s',status:'completed',action:{sources:topics.map(t=>({url:t.source_urls[0]}))},results:searchResults(topics.map(t=>({url:t.source_urls[0]})))});
  const s=await setup([result],{now:()=>Date.parse('2026-12-29T12:00:00Z')});try{
   let w=await s.create({kind:'topics'});w=(await s.call('/work/'+w.id+'/step',{seq:0})).data;
   assert.equal(w.state.stage,'selection');assert.equal(w.state.proposals.status,'complete');assert.equal(w.state.proposals.topics.length,count);assert.equal(w.state.drafts.length,0);assert.equal(w.steps[0].status,'completed');assert.equal(w.steps[0].error,null);assert.equal(s.requests.length,1);
   assert.equal(Number(w.steps[0].cost),usageCost('gpt-6.1-sol',result).usd);
   const snapshot=JSON.stringify(w);assert.equal((await s.call('/work/'+w.id+'/step',{seq:0})).data.seq,1);assert.equal(s.requests.length,1);
   assert.equal((await s.call('/work/'+w.id+'/step',{seq:1})).data.error,'WORK_PAUSED_OR_DONE');assert.equal(s.requests.length,1);
   assert.equal(JSON.stringify((await s.call('/work/'+w.id)).data),snapshot);
   const selected=await s.create({selected_from:w.id,selected_index:0});assert.equal(selected.state.stage,'research');assert.equal(s.requests.length,1);
  }finally{await s.pg.close();}
 }
});
test('no suitable topics is a successful metered terminal result and cannot start writing or repeat a paid step',async()=>{
 const result=output({topics:[],recommendation:{topic_index:null,reason:null},no_topics_reason:'No researched development has a sufficiently supported reader consequence.'});result.output.unshift(report.output[0]);
 const s=await setup([result]);try{
  let w=await s.create({kind:'topics'});w=(await s.call('/work/'+w.id+'/step',{seq:0})).data;
  assert.equal(w.state.stage,'selection');assert.equal(w.state.proposals.status,'empty');assert.equal(w.state.proposals.recommendation,null);assert.equal(w.steps[0].status,'completed');assert.equal(w.steps[0].error,null);assert.equal(Number(w.steps[0].cost),usageCost('gpt-6.1-sol',result).usd);assert.equal(w.state.drafts.length,0);
  assert.equal((await s.create({selected_from:w.id,selected_index:0})).error,'INVALID_SELECTION');
  await s.call('/work/'+w.id+'/step',{seq:0});await s.call('/work/'+w.id+'/step',{seq:1});await s.call('/work/'+w.id+'/settings',{model:'gpt-6.1-sol',budget:3,auto_repairs:false,resume:true});assert.equal(s.requests.length,1);
 }finally{await s.pg.close();}
});
test('field diagnostics persist without rejected payload and retain actual cost, history and no-replay guards',async()=>{
 const invalid=judged({title:'confidential synthetic rejected value',format:'Signal'});const result=output(shortlist([invalid],{topic_index:0,reason:'Invalid candidate'}));result.output.unshift(report.output[0]);
 const s=await setup([result]);try{
  let w=await s.create({kind:'topics'});w=(await s.call('/work/'+w.id+'/step',{seq:0})).data;
  assert.equal(w.state.proposals.status,'failed');const rejected=w.state.proposals.rejected[0];assert(rejected.issues.some(v=>v.field==='format'&&v.code==='INVALID_VALUE'));assert(!JSON.stringify(rejected).includes('confidential'));assert.equal(w.steps[0].status,'failed');assert.equal(Number(w.steps[0].cost),usageCost('gpt-6.1-sol',result).usd);
  const before=JSON.stringify(w.steps);await s.call('/work/'+w.id+'/step',{seq:0});assert.equal(s.requests.length,1);assert.equal(JSON.stringify((await s.call('/work/'+w.id)).data.steps),before);
 }finally{await s.pg.close();}
});
test('malformed structured output persists only safe diagnostics while accounting for the single provider response',async()=>{
 const result=structuredClone(report);result.output[1].content[0].text='confidential malformed body';
 const s=await setup([result]);try{
  let w=await s.create({kind:'topics'});w=(await s.call('/work/'+w.id+'/step',{seq:0})).data;
  assert.equal(w.state.stage,'error');assert.equal(w.steps[0].error,'INVALID_PROPOSALS');assert.deepEqual(w.state.proposal_diagnostics.issues,[{field:'response',code:'INVALID_JSON'}]);assert(!JSON.stringify(w).includes('confidential'));assert.equal(Number(w.steps[0].cost),usageCost('gpt-6.1-sol',result).usd);
  assert.equal((await s.call('/work/'+w.id+'/settings',{model:'gpt-6.1-sol',budget:3,auto_repairs:false,resume:true})).data.error,'NEW_DISCOVERY_AUTHORIZATION_REQUIRED');assert.equal(s.requests.length,1);
 }finally{await s.pg.close();}
});
