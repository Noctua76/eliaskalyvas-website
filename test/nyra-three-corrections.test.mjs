import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {fixture} from './fixture.mjs';
import {threeCorrections} from './fixtures/nyra-three-corrections.mjs';
import {proposeTopics,DISCOVERY_POLICY} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {readerSelectable} from '../supabase/functions/nyra-api/lib/reader-eligibility.mjs';
import {quantitativeIssues} from '../supabase/functions/nyra-api/lib/claim-quantities.mjs';
import {createWorkspaceHandler} from '../supabase/functions/nyra-api/lib/workspace.mjs';
import {searchResults} from './proposal-fixture.mjs';
const require=createRequire(import.meta.url),now=Date.parse('2026-12-30T12:00:00Z');
const owner='dad84105-d898-4194-bbe1-721a2636e543',token='header.'+Buffer.from(JSON.stringify({aal:'aal2'})).toString('base64url')+'.signature';
const env={NYRA_ENABLED:'true',OPENAI_API_KEY:'synthetic-never-used',NYRA_MODEL:'gpt-6.1-sol',ALLOWED_ORIGINS:'https://eliaskalyvas.gr'};
const raw=t=>({topics:[t],recommendation:{topic_index:0,reason:'Synthetic model recommendation'},no_topics_reason:null});
let dir,Results;
before(async()=>{
 dir=await mkdtemp(join(tmpdir(),'nyra-three-corrections-'));const file=join(dir,'preview.mjs');
 const result=await build({entryPoints:[new URL('../src/operations/NyraLab.jsx',import.meta.url).pathname],outfile:file,bundle:true,platform:'node',format:'esm',write:false,loader:{'.css':'empty'},define:{'import.meta.env':'{}'},plugins:[{name:'same-react',setup(b){b.onResolve({filter:/^react$/},()=>({path:require.resolve('react'),external:true}));}}]});
 await writeFile(file,result.outputFiles[0].text);Results=(await import(pathToFileURL(file))).TopicProposalResults;
});
after(async()=>{await rm(dir,{recursive:true,force:true});});
async function preview(proposals,eligible){
 const dom=new JSDOM('<div id="root"></div>'),clock=Date.now,old={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};let root;
 try{
  Date.now=()=>now; // Same synthetic instant as assessment/server, not CI wall time.
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true,fetch:async()=>assert.fail('Network forbidden')});
  root=(await import('react-dom/client')).createRoot(document.getElementById('root'));
  await act(async()=>root.render(React.createElement(Results,{proposals,gr:true,busy:false,images:[],onSelect:()=>assert.fail('Writing forbidden')})));
  assert.equal(document.querySelectorAll('.nyra-topic-grid>article').length,eligible?1:0);
  assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,eligible?1:0);
  assert.equal(document.body.textContent.includes('Συντακτική πρόταση:'),eligible);
  if(eligible)for(const field of ['reader-impact','editorial-relevance','opening','event'])assert(document.querySelector(`[data-preview-field=${field}]`));
 }finally{if(root)await act(async()=>root.unmount());Date.now=clock;Object.assign(globalThis,old);dom.window.close();}
}
async function directSelectionIsBlocked(topic,sources){
 const f=await fixture();let providerCalls=0;
 try{
  for(const name of ['20261022073258_nyra_persistent_editorial_workspace.sql','20261022082003_nyra_article_presentation.sql'])await f.pg.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
  await f.pg.query('insert into auth.users(id) values ($1)',[owner]);await f.pg.query('insert into website_owners(user_id) values ($1)',[owner]);f.users.set(token,{id:owner});
  const handler=createWorkspaceHandler({db:f.db,env,now:()=>now,fetcher:async()=>{providerCalls++;assert.fail('Provider call forbidden');},sourceFetcher:async()=>assert.fail('Source fetch forbidden')});
  const call=async(path,body)=>{const response=await handler(new Request('https://unit.invalid/functions/v1/nyra-api'+path,{method:body===undefined?'GET':'POST',headers:{Origin:'https://eliaskalyvas.gr',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}));return {status:response.status,data:await response.json()};};
  const assignment={kind:'topics',topic:'Synthetic topic search',direction:'',language:'gr',format:'signal',model:'gpt-6.1-sol',budget:3,auto_repairs:false};
  const work=(await call('/work',assignment)).data;assert(work.id);
  const state={...work.state,stage:'selection',proposals:{...raw(topic),status:'complete',discovery_policy:DISCOVERY_POLICY,sources}};
  await f.pg.query('update nyra_work set state=$1 where id=$2',[state,work.id]);
  const before=(await call('/work/'+work.id)).data;
  const blocked=await call('/work',{...assignment,kind:'article',selected_from:work.id,selected_index:0});assert.equal(blocked.data.error,'INVALID_SELECTION');
  assert.equal((await f.pg.query("select count(*)::int as n from nyra_work where kind='article'")).rows[0].n,0);assert.equal(providerCalls,0);
  const after=(await call('/work/'+work.id)).data;assert.deepEqual(after.state,before.state);assert.deepEqual(after.steps,before.steps);assert.equal(after.spent,before.spent);assert.equal(after.active_seq,before.active_seq);
 }finally{await f.pg.close();}
}
// Three tests, one per finding; each covers mocked assessment, UI and server.
for(const c of threeCorrections)test(c.name,async()=>{
 let mockedCalls=0;
 const assess=topic=>proposeTopics({env,assignment:{language:'gr'},now:()=>now,signal:new AbortController().signal,fetcher:async(url)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');mockedCalls++;
  return Response.json({status:'completed',usage:{input_tokens:100,output_tokens:50},output:[{id:'three-synthetic-search',type:'web_search_call',status:'completed',action:{type:'search',sources:c.sources},results:searchResults(c.sources)},{type:'message',content:[{type:'output_text',text:JSON.stringify(raw(topic)),annotations:[]}]}]});
 }});
 const bad=await assess(c.bad);assert.equal(bad.topics.length,0);assert.equal(bad.recommendation,null);assert(bad.rejected[0].issues.some(i=>i.field===c.field&&i.code===c.code),JSON.stringify(bad.rejected));
 const good=await assess(c.good);assert.equal(good.topics.length,1,JSON.stringify(good.rejected));assert.equal(good.recommendation.topic_index,0);
 assert.equal(mockedCalls,2);assert.equal(readerSelectable(c.bad,c.sources,{now}),false);assert.equal(readerSelectable(c.good,c.sources,{now}),true);
 const stored={...raw(c.bad),status:'complete',discovery_policy:DISCOVERY_POLICY,sources:c.sources},before=JSON.stringify(stored);
 await preview(stored,false);await preview({...good,sources:c.sources},true);assert.equal(JSON.stringify(stored),before);
 await directSelectionIsBlocked(c.bad,c.sources);
 if(c.field==='why_significant'){
  assert.equal(readerSelectable({...c.bad,why_significant:'Στην Ελλάδα ο κανόνας προσλήψεων με AI ισχύει ήδη.'},c.sources,{now}),false);
  const mention=structuredClone(c.sources);mention[0].reader_evidence[0].text+=' The AI hiring rule is available today in the United Kingdom for job candidates with access to appeal, with reader interest in Greece.';
  assert.equal(readerSelectable(c.bad,mention,{now}),false);
  const greekSource={url:'https://example.invalid/synthetic-greek-rule',reader_evidence:[{call_id:'synthetic-greek-evidence',text:'The AI hiring rule is available today in Greece for job candidates with access to appeal.'}]};
  assert.equal(readerSelectable({...c.bad,source_urls:[...c.bad.source_urls,greekSource.url]},[...c.sources,greekSource],{now}),true);
 }
 if(c.name.startsWith('household')){
  const quoted='A discount of 10% for households, a discount of 20% for businesses',claim={subject:'digital tariff',change:'discount',audience:'households'};
  assert.deepEqual(quantitativeIssues('A discount of 10% for households',quoted,claim),[]);assert(quantitativeIssues('A discount of 20% for households',quoted,claim).length);
  const neutral={...c.good,title:'Digital tariff: lower bills for households'};assert.equal((await assess(neutral)).topics.length,1);await preview({...raw(neutral),status:'complete',discovery_policy:DISCOVERY_POLICY,sources:c.sources},true);
 }
 if(c.name.startsWith('application')){
  const opening={...c.good,title:'Digital training benefit: applications will open on 2027-01-10'};assert.equal((await assess(opening)).topics.length,1);await preview({...raw(opening),status:'complete',discovery_policy:DISCOVERY_POLICY,sources:c.sources},true);
 }
});
