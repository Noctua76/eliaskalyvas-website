import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {JSDOM} from 'jsdom';
import {readerProposals,readerTopics} from './fixtures/nyra-reader-preview.mjs';
import {boundCase,sourceFor,parkingBorrowed,parkingMixedSource,openedTraining,generalClaimCases} from './fixtures/nyra-claim-cases.mjs';
import {meeting,falseAvailability,directImpact,conditionalImpact,eligibilitySources,eligibilityData} from './fixtures/nyra-eligibility-cases.mjs';
import {assessProposals} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {fieldFailures,fieldParaphrases} from './fixtures/nyra-card-field-cases.mjs';
import {quantifiedFailures,quantifiedParaphrases} from './fixtures/nyra-quantified-cases.mjs';
import {scopeExamples,outsideScope,scopeSources,scopeData} from './fixtures/nyra-editorial-scope.mjs';
const require=createRequire(import.meta.url);
for(const gr of [true,false])test(`thematic relevance is visible before selection and survives local preview reopening (${gr?'GR':'EN'})`,async()=>mounted(async({render,dom})=>{
 for(const t of scopeExamples){
  const proposals={...scopeData([t]),status:'complete',discovery_policy:'nyra-discovery-0.4',editorial_scope_policy:'nyra-editorial-scope-0.1',sources:scopeSources([t])},before=JSON.stringify(proposals);
  await render({proposals,gr,busy:false,onSelect:()=>assert.fail('Writing forbidden'),images:[]});
  const card=document.querySelector('.nyra-topic-grid>article'),preview=card.querySelector('.nyra-topic-preview'),relevance=card.querySelector('[data-preview-field=editorial-relevance]');
  assert(relevance.textContent.includes(t.why_significant));assert(relevance.compareDocumentPosition(card.querySelector('button'))&dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert(card.querySelector('[data-preview-field=reader-impact]').textContent.includes(t.reader_importance));assert(card.querySelector('[data-preview-field=opening]').textContent.includes(t.proposed_opening));
  assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'complete');
  await act(async()=>preview.querySelector(':scope>summary').click());assert.equal(preview.open,false);
  await act(async()=>preview.querySelector(':scope>summary').click());assert.equal(preview.open,true);assert(relevance.textContent.includes(t.why_significant));assert.equal(JSON.stringify(proposals),before);
 }
}));
test('out-of-scope stored verdicts cannot be recommended or selected even with valid source evidence',async()=>mounted(async({render})=>{
 for(const t of outsideScope){
  const proposals={...scopeData([t,scopeExamples[0]],0),status:'complete',discovery_policy:'nyra-discovery-0.4',sources:scopeSources([t,scopeExamples[0]])},before=JSON.stringify(proposals);
  await render({proposals,gr:true,busy:false,onSelect:()=>assert.fail('No article'),images:[]});
  const cards=[...document.querySelectorAll('.nyra-topic-grid>article')];assert.equal(cards.length,1);assert.equal(cards[0].querySelector('h3').textContent,scopeExamples[0].title);
  assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,1);assert(!document.body.textContent.includes('Συντακτική πρόταση:'));assert.equal(JSON.stringify(proposals),before);
  await render({proposals:{...proposals,topics:[t]},gr:true,busy:false,onSelect:()=>assert.fail('No article'),images:[]});assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,0);
 }
}));
test('the discovery form describes the approved subject hierarchy in both languages without starting a request',async()=>{
 for(const lang of ['el','en'])await mounted(async({render})=>{
  await render({lang,token:async()=>'synthetic',onUnauthorized:()=>{}},Lab);
  const text=document.querySelector('[data-editorial-scope]').textContent;
  for(const phrase of lang==='el'?['Πρώτα τεχνολογία','επαγγελματική ανάπτυξη','Κοινωνικά θέματα μόνο','Ευκαιρίες και αρνητικές επιπτώσεις','Ελλάδα και το εξωτερικό']:['Technology and AI first','professional development','Social stories require','Opportunities and negative impacts','Greece and abroad'])assert(text.includes(phrase),phrase);
 },async(url,init)=>{assert.equal(init.method,'GET');if(url.endsWith('/status'))return Response.json({});if(url.endsWith('/work'))return Response.json({work:[]});throw Error('UNEXPECTED_NETWORK_TARGET');});
});
test('numeric/date/why-now contradictions cannot be recommended or selected; grounded paraphrases retain preview actions',async()=>mounted(async({render})=>{
 for(const {topic,sources}of quantifiedFailures){
  const raw={...eligibilityData([topic],0),status:'complete',sources},before=JSON.stringify(raw);
  await render({proposals:raw,gr:true,busy:false,onSelect:()=>assert.fail('Writing forbidden'),images:[]});
  assert.equal(document.querySelectorAll('.nyra-topic-grid>article').length,0,topic.title);assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,0);
  assert(!document.body.textContent.includes('Συντακτική πρόταση:'));assert.equal(JSON.stringify(raw),before);
 }
 for(const {topic,sources}of quantifiedParaphrases){await render({proposals:{...eligibilityData([topic],0),status:'complete',sources},gr:true,busy:false,onSelect:()=>assert.fail('No article step'),images:[]});assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,1,topic.title);assert(document.body.textContent.includes('Συντακτική πρόταση:'));}
}));
test('a wrong title, opening or summary cannot be recommended or selected despite a correct reader sentence; supported paraphrases can',async()=>mounted(async({render})=>{
 for(const {topic,sources}of fieldFailures){
  const raw={...eligibilityData([topic],0),status:'complete',sources},before=JSON.stringify(raw);
  await render({proposals:raw,gr:true,busy:false,onSelect:()=>assert.fail('Writing forbidden'),images:[]});
  assert.equal(document.querySelectorAll('.nyra-topic-grid>article').length,0,topic.title);
  assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,0);assert(!document.body.textContent.includes('Συντακτική πρόταση:'));assert.equal(JSON.stringify(raw),before);
 }
 for(const {topic,sources}of fieldParaphrases){await render({proposals:{...eligibilityData([topic],0),status:'complete',sources},gr:true,busy:false,onSelect:()=>assert.fail('No article step'),images:[]});assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,1);assert(document.body.textContent.includes('Συντακτική πρόταση:'));}
}));
test('claim-specific binding excludes audited cases under every saved-policy tag, with no recommendation/action or network request',async()=>mounted(async({render})=>{
 for(const [bad,sources]of [[parkingBorrowed,[parkingMixedSource]],[openedTraining,[sourceFor(conditionalImpact)]]])for(const policy of [undefined,'nyra-discovery-0.2','nyra-discovery-0.3']){
  const good=generalClaimCases[0],d={...eligibilityData([bad,good],0),status:'complete',discovery_policy:policy,sources:[...sources,sourceFor(good)]},before=JSON.stringify(d),selected=[];
  await render({proposals:d,gr:true,busy:false,onSelect:i=>selected.push(i),images:[]});
  const cards=[...document.querySelectorAll('.nyra-topic-grid>article')];assert.equal(cards.length,1);assert.equal(cards[0].querySelector('h3').textContent,good.title);assert(!document.body.textContent.includes('Συντακτική πρόταση:'));assert.deepEqual(selected,[]);assert.equal(JSON.stringify(d),before);
  await render({proposals:{...d,topics:[bad]},gr:true,busy:false,onSelect:()=>assert.fail('Must not start writing'),images:[]});
  assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,0);assert(document.querySelector('.nyra-topic-excluded').textContent.includes(bad.title));
 }
}));
test('valid claims across sectors and current/scheduled/conditional timing remain selectable before writing',async()=>mounted(async({render})=>{
 for(const t of generalClaimCases){await render({proposals:{...eligibilityData([t]),status:'complete',discovery_policy:'nyra-discovery-0.3',sources:[sourceFor(t)]},gr:true,busy:false,onSelect:()=>assert.fail('No writing'),images:[]});assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,1);assert(document.body.textContent.includes('Συντακτική πρόταση:'));}
}));
test('wrong audience/time or a future claim asserted current is excluded by the UI beyond the audited examples',async()=>mounted(async({render})=>{
 for(const base of generalClaimCases)for(const mutate of [t=>t.reader_claim.audience='everyone',t=>t.reader_claim.when='an unsupported time',t=>t.title='Different unrelated measure is available now']){
  const t=structuredClone(base);mutate(t);await render({proposals:{...eligibilityData([t]),status:'complete',sources:[sourceFor(base)]},gr:false,busy:false,onSelect:()=>assert.fail('No writing'),images:[]});assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,0);assert(!document.body.textContent.includes('Editorial recommendation:'));
 }
}));
for(const bad of [meeting,falseAvailability])for(const gr of [true,false]){
 test(`audited ineligible ${bad.event_key} is neither selectable nor recommended (${gr?'GR':'EN'})`,async()=>mounted(async({render})=>{
  const selected=[],raw={...eligibilityData([bad,directImpact],0),status:'complete',discovery_policy:'nyra-discovery-0.3',sources:eligibilitySources};
  for(const d of [raw,{...assessProposals(eligibilityData([bad,directImpact],0),eligibilitySources,{now:Date.parse('2026-12-30T12:00:00Z')}),sources:eligibilitySources}]){
   await render({proposals:d,gr,busy:false,onSelect:i=>selected.push(i),images:[]});
   const cards=[...document.querySelectorAll('.nyra-topic-grid>article')];assert.equal(cards.length,1);assert.equal(cards[0].querySelector('h3').textContent,directImpact.title);
   assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,1);assert(!document.body.textContent.includes(gr?'Συντακτική πρόταση:':'Editorial recommendation:'));assert.deepEqual(selected,[]);
  }
  await render({proposals:{...raw,topics:[bad]},gr,busy:false,onSelect:i=>selected.push(i),images:[]});
  assert.equal(document.querySelectorAll('.nyra-topic-grid>article').length,0);assert.equal(document.querySelectorAll('button').length,0);assert.deepEqual(selected,[]);
 }));
}
test('valid direct and conditional cards retain recommendation/actions without any test selection or network call',async()=>mounted(async({render})=>{
 const d={...assessProposals(eligibilityData([directImpact,conditionalImpact],1),eligibilitySources,{now:Date.parse('2026-12-30T12:00:00Z')}),sources:eligibilitySources};
 await render({proposals:d,gr:true,busy:false,onSelect:()=>assert.fail('Writing must not start'),images:[]});
 assert.equal(document.querySelectorAll('.nyra-topic-grid>article').length,2);assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,2);assert(document.body.textContent.includes('Συντακτική πρόταση: '+conditionalImpact.title));
}));
test('filtering a stale shortlist preserves the original valid selection index rather than selecting the excluded topic',async()=>mounted(async({render})=>{
 const selected=[],d={...eligibilityData([meeting,directImpact],1),status:'complete',discovery_policy:'nyra-discovery-0.3',sources:eligibilitySources};
 await render({proposals:d,gr:true,busy:false,onSelect:i=>selected.push(i),images:[]});
 await act(async()=>document.querySelector('.nyra-topic-grid button').click());
 assert.deepEqual(selected,[1]); // Local spy only: no API, article creation or writing.
}));
let dir,Results,Lab;
before(async()=>{
 dir=await mkdtemp(join(tmpdir(),'nyra-topic-result-ui-'));const file=join(dir,'lab.mjs');
 const result=await build({entryPoints:[new URL('../src/operations/NyraLab.jsx',import.meta.url).pathname],outfile:file,bundle:true,platform:'node',format:'esm',write:false,loader:{'.css':'empty'},define:{'import.meta.env':JSON.stringify({VITE_OPERATIONS_API_URL:'https://unit.invalid/website-api'})},plugins:[{name:'same-react',setup(b){b.onResolve({filter:/^react$/},()=>({path:require.resolve('react'),external:true}));}}]});
 await writeFile(file,result.outputFiles[0].text);const module=await import(pathToFileURL(file));Results=module.TopicProposalResults;Lab=module.default;
});
after(async()=>{await rm(dir,{recursive:true,force:true});});
const topic=i=>boundCase({subject:'Synthetic topic '+i,id:'synthetic-ui-'+i});
const proposals=(count,status,recommendation=null)=>{const topics=Array.from({length:count},(_,i)=>topic(i));return {status,topics,sources:topics.map(sourceFor),recommendation,rejected:[],created_at:'2026-12-29T12:00:00Z'};};

async function mounted(run,fetcher=async()=>{throw new Error('UNEXPECTED_NETWORK_CALL');}){
 const dom=new JSDOM('<div id="root"></div>',{url:'https://unit.invalid'}),old={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};let root;
 try{
  globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.fetch=fetcher;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const {createRoot}=await import('react-dom/client');root=createRoot(document.getElementById('root'));
  const render=async(props,Component=Results)=>act(async()=>root.render(React.createElement(Component,props)));
  await run({render,dom});
 }finally{if(root)await act(async()=>root.unmount());Object.assign(globalThis,old);dom.window.close();}
}
for(const gr of [true,false]){
 test(`reader preview shows title, impact, opening, dated event and sources before selection; toggling is local (${gr?'GR':'EN'})`,async()=>mounted(async({render,dom})=>{
  const selected=[],data=structuredClone(readerProposals),before=JSON.stringify(data);
  await render({proposals:data,gr,busy:false,onSelect:i=>selected.push(i),images:[]});
  assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'complete');
  const cards=[...document.querySelectorAll('.nyra-topic-grid>article')];assert.equal(cards.length,2);
  for(const [i,card]of cards.entries()){
   const t=data.topics[i],preview=card.querySelector('.nyra-topic-preview');assert(preview.open);
   assert.equal(card.querySelector('h3').textContent,t.title);
   assert(card.querySelector('[data-preview-field=reader-impact]').textContent.includes(t.reader_importance));
   assert(card.querySelector('[data-preview-field=opening]').textContent.includes(t.proposed_opening));
   const event=card.querySelector('[data-preview-field=event]');assert(event.textContent.includes(t.what_happened));assert(event.textContent.includes(t.why_now));assert(event.textContent.includes(t.event_date));assert(event.textContent.includes(t.publication_date));
   const link=event.querySelector('a');assert.equal(link.href,t.source_urls[0]);assert.equal(link.rel,'noopener noreferrer');
   for(const field of card.querySelectorAll('[data-preview-field]'))assert(field.compareDocumentPosition(card.querySelector('button'))&dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
   await act(async()=>preview.querySelector(':scope>summary').click());assert.equal(preview.open,false);
   await act(async()=>preview.querySelector(':scope>summary').click());assert.equal(preview.open,true);
   assert(preview.textContent.includes(t.proposed_opening));
  }
  assert.deepEqual(selected,[]);assert.equal(JSON.stringify(data),before);
  assert(document.body.textContent.includes(data.recommendation.reason));
  await act(async()=>cards[1].querySelector('button').click());assert.deepEqual(selected,[1]);
 }));
 test(`legacy records disclose missing opening without generating or rewriting them (${gr?'GR':'EN'})`,async()=>mounted(async({render})=>{
  const d=proposals(1,'partial');delete d.topics[0].reader_claim;delete d.topics[0].proposed_opening;const before=JSON.stringify(d);await render({proposals:d,gr,busy:false,onSelect:()=>{},images:[]});
  assert(document.body.textContent.includes(gr?'Δεν έχει αποθηκευτεί προτεινόμενο άνοιγμα':'No proposed opening was saved'));
  assert.equal(JSON.stringify(d),before);assert.equal(document.querySelectorAll('.nyra-topic-preview').length,0);assert(document.querySelector('.nyra-topic-excluded'));assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,0);
 }));
}
test('a conditional impact is displayed with its prerequisite before selection, without HTML execution',async()=>mounted(async({render})=>{
 const d={...structuredClone(readerProposals),topics:[structuredClone(readerTopics[2])],recommendation:null,status:'partial'};
 await render({proposals:d,gr:false,busy:false,onSelect:()=>{},images:[]});
 assert(document.querySelector('[data-preview-field=reader-impact]').textContent.includes(d.topics[0].impact_condition));
 assert(document.body.textContent.includes('Future / conditional impact'));assert.equal(document.querySelectorAll('img').length,0);
 d.topics[0].proposed_opening='<img src=x onerror=alert(1)> '+d.topics[0].proposed_opening;
 await render({proposals:d,gr:false,busy:false,onSelect:()=>assert.fail('Unverified markup cannot select'),images:[]});
 assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,0);assert.equal(document.querySelectorAll('img').length,0);
}));
test('opening, closing, and reopening a saved preview preserves cost/history and makes GET requests only',async()=>{
 const work={id:'synthetic-reader-work',title:'Saved reader-first shortlist',kind:'topics',model:'gpt-6.1-sol',budget:3,spent:.210926,seq:1,active_seq:null,auto_repairs:false,created_at:'2026-12-30T12:00:00Z',steps:[{seq:0,stage:'proposals',model:'gpt-6.1-sol',status:'complete',cost:.210926,usage:{input_tokens:100,output_tokens:100}}],state:{assignment:{language:'gr'},stage:'selection',proposals:structuredClone(readerProposals),drafts:[]}},before=JSON.stringify(work),requests=[];
 await mounted(async({render})=>{
  await render({lang:'el',token:async()=>'synthetic-token',onUnauthorized:()=>{}},Lab);
  const open=async()=>act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent===work.title).click());
  await open();const first=document.querySelector('.nyra-topic-preview');assert(first.open);
  await act(async()=>first.querySelector(':scope>summary').click());assert.equal(first.open,false);
  await act(async()=>first.querySelector(':scope>summary').click());assert.equal(first.open,true);
  await open();
  assert(document.querySelector('[data-preview-field=opening]').textContent.includes(readerTopics[0].proposed_opening));
  assert.equal(document.querySelectorAll('.nyra-topic-grid>article').length,2);assert(document.body.textContent.includes('$0.2109'));
  assert(requests.every(r=>r.method==='GET'));assert(!requests.some(r=>/\/step|\/settings|\/recover|\/reassess/.test(r.url)));assert.equal(JSON.stringify(work),before);
 },async(url,init)=>{
  requests.push({url,method:init.method});assert.equal(init.method,'GET');
  if(url.endsWith('/status'))return Response.json({});if(url.endsWith('/work'))return Response.json({work:[work]});
  if(url.endsWith('/work/'+work.id))return Response.json(structuredClone(work));
  if(url.endsWith('/topic-images'))return Response.json({images:[]});
  throw Error('UNEXPECTED_NETWORK_TARGET');
 });
});
for(const gr of [true,false]){
 test(`complete has three selectable topics and an actual editorial recommendation (${gr?'GR':'EN'})`,async()=>mounted(async({render})=>{
  const selected=[],data=proposals(3,'complete',{topic_index:1,reason:'Editorial merit, not measured popularity'}),before=JSON.stringify(data);
  await render({proposals:data,gr,busy:false,onSelect:i=>selected.push(i)});
  assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'complete');
  assert(document.body.textContent.includes(gr?'τρεις έγκυρες προτάσεις':'three valid proposals'));
  assert(document.body.textContent.includes('Synthetic topic 1'));assert(document.body.textContent.includes('Editorial merit, not measured popularity'));
  assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,3);assert.equal(selected.length,0);
  await act(async()=>document.querySelectorAll('.nyra-topic-grid button')[2].click());assert.deepEqual(selected,[2]);assert.equal(JSON.stringify(data),before);
 }));
 test(`partial names missing candidates while preserving a valid recommendation (${gr?'GR':'EN'})`,async()=>mounted(async({render})=>{
  for(const count of [1,2]){
   await render({proposals:proposals(count,'partial',{topic_index:0,reason:'Supported editorial preference'}),gr,busy:false,onSelect:()=>{}});
   assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'partial');
   assert(document.body.textContent.includes(gr?`${count} από τις 3`:`${count} of 3`));
   assert(document.body.textContent.includes(gr?`Λείπουν ${3-count}`:`${3-count} valid proposals are missing`));
   assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,count);assert(document.body.textContent.includes('Supported editorial preference'));
  }
 }));
 test(`three valid topics without a recommendation are explicitly unranked, not complete (${gr?'GR':'EN'})`,async()=>mounted(async({render})=>{
  await render({proposals:proposals(3,'partial'),gr,busy:false,onSelect:()=>{}});
  assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'partial');
  assert(document.body.textContent.includes(gr?'Δεν υπάρχει αξιόπιστη συντακτική σύσταση':'No reliable editorial recommendation'));
  assert(document.body.textContent.includes(gr?'δεν έχουν προτεραιοποιηθεί':'have not been ranked'));
  assert(!document.body.textContent.includes(gr?'Ολοκληρωμένο αποτέλεσμα':'Complete result'));
  assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,3);
 }));
 test(`failed has no selection invitation or button and preserves rejection diagnostics (${gr?'GR':'EN'})`,async()=>mounted(async({render})=>{
  const data=proposals(0,'failed');data.rejected=[{input_index:0,title:'Rejected source',reason:'UNVERIFIED_CITATION'}];
  const selected=[];await render({proposals:data,gr,busy:false,onSelect:i=>selected.push(i)});
  assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'failed');
  assert.equal(document.querySelectorAll('button').length,0);assert.equal(selected.length,0);
  assert(document.body.textContent.includes(gr?'καμία έγκυρη πρόταση':'no valid proposals'));
  assert(!document.body.textContent.includes(gr?'Μπορείς να επιλέξεις':'You may select'));
  assert(!document.body.textContent.includes(gr?'Μερικό αποτέλεσμα':'Partial result'));
  assert(document.body.textContent.includes('UNVERIFIED_CITATION'));
  assert(document.body.textContent.includes(gr?'Δεν γίνεται αυτόματη χρεώσιμη επανάληψη':'No automatic paid retry'));
  assert(document.body.textContent.includes(gr?'χωριστή έγκριση':'separate approval'));
 }));
}
test('invalid recommendations and contradictory complete labels never imply completed prioritization',async()=>mounted(async({render})=>{
 for(const recommendation of [undefined,{topic_index:5,reason:'Unsupported index'},{topic_index:-1,reason:'Negative index'},{topic_index:0,reason:'   '}]){
  await render({proposals:proposals(3,'complete',recommendation),gr:false,busy:false,onSelect:()=>{}});
  assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'partial');assert(document.body.textContent.includes('have not been ranked'));assert(!document.body.textContent.includes('undefined'));
 }
 await render({proposals:proposals(0,'complete',{topic_index:0,reason:'Stale recommendation'}),gr:false,busy:false,onSelect:()=>{}});
 assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'failed');assert.equal(document.querySelectorAll('button').length,0);assert(!document.body.textContent.includes('Stale recommendation'));
}));
test('rerendering to failed clears stale cards and recommendation, escapes text and never starts a call',async()=>mounted(async({render})=>{
 const data=proposals(3,'complete',{topic_index:1,reason:'Earlier preference'});data.topics[0].title='<img src=x onerror=alert(1)>';
 const selections=[];await render({proposals:data,gr:false,busy:true,onSelect:i=>selections.push(i)});
 assert.equal(document.querySelectorAll('img').length,0);assert(document.body.textContent.includes('<img src=x onerror=alert(1)>'));
 assert([...document.querySelectorAll('button')].every(b=>b.disabled));
 await render({proposals:proposals(1,'partial'),gr:false,busy:false,onSelect:i=>selections.push(i)});
 await render({proposals:proposals(0,'failed'),gr:false,busy:false,onSelect:i=>selections.push(i)});
 assert.equal(document.querySelectorAll('.nyra-topic-grid article').length,0);assert(!document.body.textContent.includes('Earlier preference'));assert.deepEqual(selections,[]);
}));
test('opening a failed saved work shows no topic-selection phase and performs GET readbacks only',async()=>{
 const work={id:'synthetic-work',title:'Saved failed topics',kind:'topics',created_at:'2026-12-29T12:00:00Z',model:'gpt-6.1-sol',budget:3,spent:.188266,seq:1,active_seq:null,auto_repairs:false,next_estimate:0,steps:[{seq:0,stage:'proposals',model:'gpt-6.1-sol',status:'failed',error:'NO_VERIFIED_PROPOSALS',cost:.188266,usage:{input_tokens:52002,output_tokens:2865}}],state:{stage:'selection',drafts:[],proposals:proposals(0,'failed')}},before=JSON.stringify(work),requests=[];
 await mounted(async({render})=>{
  await render({lang:'en',token:async()=>'synthetic-token',onUnauthorized:()=>{}},Lab);
  await act(async()=>{await new Promise(r=>setTimeout(r,20));});
  const history=[...document.querySelectorAll('button')].find(b=>b.textContent===work.title);assert(history);
  await act(async()=>history.click());await act(async()=>{await new Promise(r=>setTimeout(r,20));});
  assert(document.body.textContent.includes('No valid proposals'));assert(!document.body.textContent.includes('Choose a topic'));
  assert(!document.body.textContent.includes('You may select a retained candidate'));assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,0);
  assert(document.body.textContent.includes('$0.1883'));assert(document.body.textContent.includes('52002'));assert(document.body.textContent.includes('NO_VERIFIED_PROPOSALS'));
  assert(requests.every(r=>r.method==='GET'));assert(!requests.some(r=>/\/step|\/settings|\/recover|\/reassess/.test(r.url)));assert.equal(JSON.stringify(work),before);
 },async(url,init)=>{
  requests.push({url,method:init.method});assert.equal(init.method,'GET');
  if(url.endsWith('/status'))return Response.json({prompt_version:'nyra-core-0.10',models:{},topic_labels:{},hashtag_labels:{}});
  if(url.endsWith('/work'))return Response.json({work:[work]});
  if(url.endsWith('/work/'+work.id))return Response.json(work);
  throw new Error('UNEXPECTED_NETWORK_TARGET');
 });
});

test('saved topic cards load private thumbnails through GET without selecting or starting an article',async()=>{
 const saved={...proposals(2,'complete',{topic_index:0,reason:'Supported editorial judgment'}),discovery_policy:'nyra-discovery-0.2'};
 const work={id:'synthetic-work',title:'Saved editorial shortlist',kind:'topics',model:'gpt-6.1-sol',budget:3,spent:.181817,created_at:'2026-12-30T09:00:00Z',steps:[],state:{stage:'selection',proposals:saved,drafts:[]}};
 const images=['Claude.png','Capitol.jpg'].map(file=>({src:'https://upload.wikimedia.org/wikipedia/commons/'+file,source_url:'https://commons.wikimedia.org/wiki/File:'+file,alt:file}));
 const requests=[];
 await mounted(async({render,dom})=>{
  await render({lang:'en',token:async()=>'synthetic-token',onUnauthorized:()=>{}},Lab);
  const history=[...document.querySelectorAll('button')].find(button=>button.textContent===work.title);
  assert(history);
  await act(async()=>history.click());
  const cards=[...document.querySelectorAll('.nyra-topic-grid article')];
  assert.deepEqual(cards.map(card=>card.querySelector('img')?.src),images.map(image=>image.src));
  assert(cards.every(card=>card.querySelectorAll('img').length===1));
  assert(cards.every(card=>card.querySelector('img').getAttribute('referrerpolicy')==='no-referrer'));
  assert.deepEqual(cards.map(card=>card.querySelector('figure a')?.href),images.map(image=>image.source_url));
  assert.equal(requests.filter(request=>request.url.endsWith('/topic-images')).length,1);
  assert(requests.every(request=>request.method==='GET'));
  await act(async()=>cards[0].querySelector('img').dispatchEvent(new dom.window.Event('error')));
  assert(cards[0].textContent.includes('No suitable image was found.'));
  assert(cards[1].querySelector('img'));
 },async(url,init)=>{
  requests.push({url,method:init.method});
  assert.equal(init.method,'GET');
  if(url.endsWith('/status'))return Response.json({});
  if(url.endsWith('/work'))return Response.json({work:[work]});
  if(url.endsWith('/work/'+work.id))return Response.json(work);
  if(url.endsWith('/work/'+work.id+'/topic-images'))return Response.json({images});
  throw Error('UNEXPECTED_NETWORK_TARGET');
 });
});

for(const gr of [true,false]){
 test(`new editorial policy accepts one, two or three complete topics without suggesting a missing quota (${gr?'GR':'EN'})`,async()=>mounted(async({render})=>{
  const selected=[];
  for(const count of [1,2,3]){
   const d={...proposals(count,'complete',{topic_index:0,reason:'Supported editorial judgment'}),discovery_policy:'nyra-discovery-0.2'};
   Object.assign(d.topics[0],{alternative_title:'Synthetic topic 0: what changes for eligible patients?',headline_rationale:'Reader consequence without exaggeration',why_significant:'A meaningful change',who_affected:'Workers affected by the rule'});
   await render({proposals:d,gr,busy:false,onSelect:i=>selected.push(i)});
   assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'complete');assert.equal(document.querySelectorAll('.nyra-topic-grid button').length,count);assert.equal(selected.length,0);
   assert(!document.body.textContent.includes(gr?'Λείπουν':'valid proposals are missing'));assert(document.body.textContent.includes(gr?'δεν συμπληρώνεται υποχρεωτικά τριάδα':'no quota to fill'));assert(document.body.textContent.includes(d.topics[0].alternative_title));assert(document.body.textContent.includes('Reader consequence without exaggeration'));
  }
  await act(async()=>document.querySelector('.nyra-topic-grid button').click());assert.deepEqual(selected,[0]);
 }));
 test(`empty editorial result gives its reason and no recommendation or selection action (${gr?'GR':'EN'})`,async()=>mounted(async({render})=>{
  const d={...proposals(0,'empty'),discovery_policy:'nyra-discovery-0.2',no_topics_reason:'No sufficiently supported reader consequence.'};
  await render({proposals:d,gr,busy:false,onSelect:()=>assert.fail('Must not select')});
  assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'empty');assert.equal(document.querySelectorAll('button').length,0);assert(document.body.textContent.includes(d.no_topics_reason));assert(!document.body.textContent.includes(gr?'Συντακτική πρόταση:':'Editorial recommendation:'));assert(!document.body.textContent.includes(gr?'Μπορείς να επιλέξεις':'You may select'));
 }));
 test(`partial current-policy result shows bounded field diagnostics without a three-topic quota (${gr?'GR':'EN'})`,async()=>mounted(async({render})=>{
  const d={...proposals(1,'partial'),discovery_policy:'nyra-discovery-0.2',rejected:[{input_index:1,reason:'INVALID_PROPOSAL',issues:[{field:'format',code:'INVALID_VALUE'},{field:'reader_importance',code:'EMPTY'}]}]};
  await render({proposals:d,gr,busy:false,onSelect:()=>{}});assert.equal(document.querySelector('[data-proposal-status]').dataset.proposalStatus,'partial');assert(document.body.textContent.includes('format · INVALID_VALUE'));assert(document.body.textContent.includes('reader_importance · EMPTY'));assert(!document.body.textContent.includes(gr?'Λείπουν':'valid proposals are missing'));assert(document.body.textContent.includes(gr?'Δεν υπάρχει αξιόπιστη συντακτική σύσταση':'No reliable editorial recommendation'));
 }));
}
