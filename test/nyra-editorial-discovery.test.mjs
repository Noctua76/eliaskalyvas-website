import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {assessProposals,proposalFieldIssues,proposeTopics,PROPOSAL_SCHEMA,DISCOVERY_POLICY,DISCOVERY_INSTRUCTIONS,EDITORIAL_CHECKS,ProposalValidationError} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {judged,shortlist,supportedSources,searchResults} from './proposal-fixture.mjs';
const now=Date.parse('2026-12-30T12:00:00Z');
const sources=supportedSources([0,1,2].map(i=>({url:'https://reporting.example/event-'+i,title:'Synthetic event source '+i})));
const topic=i=>judged({title:['A new rule changes how employers use AI','Who can challenge an automated hiring decision?','A school AI rollout brings a new privacy choice'][i],sector:'work',what_happened:'An institution announced a distinct binding decision '+i,why_now:'The decision takes effect this week.',reader_importance:'People can challenge decisions affecting their opportunities.',event_date:'2026-12-29',publication_date:'2026-12-29',event_key:'binding-decision-'+i,discovery_window:'7_days',central_question:'How does the change affect access?',provisional_thesis:'The appeal mechanism matters as much as the tool.',original_angle:'Connect the new rule to practical choices.',counterargument:'The new process may increase compliance work.',format:'signal',source_urls:[sources[i].url]});
const data=(n=3)=>shortlist(Array.from({length:n},(_,i)=>topic(i)),{topic_index:n?0:null,reason:n?'The strongest consequence for reader decisions.':null});
const assess=d=>assessProposals(d,sources,{now});
const ajv=new Ajv({allErrors:true});const schemaValid=ajv.compile(PROPOSAL_SCHEMA);
const output=d=>({id:'synthetic-response',status:'completed',usage:{input_tokens:100,output_tokens:100},output:[{id:'search',type:'web_search_call',status:'completed',action:{type:'search',sources},results:searchResults(sources)},{type:'message',content:[{type:'output_text',text:JSON.stringify(d),annotations:[]}]}]});

test('schema and runtime reject unconstrained format/empty fields with specific non-value diagnostics',()=>{
 const good=data();assert(schemaValid(good),JSON.stringify(schemaValid.errors));
 for(const field of PROPOSAL_SCHEMA.properties.topics.items.required.filter(k=>typeof topic(0)[k]==='string')){
  for(const [value,code] of [[undefined,'REQUIRED'],[null,'INVALID_TYPE'],['  ','EMPTY'],['x'.repeat(2501),'TOO_LONG']]){
   const d=data(1);d.topics[0][field]=value;assert.equal(schemaValid(d),false,field);
   const r=assess(d);assert.equal(r.status,'failed');assert(r.rejected[0].issues.some(x=>x.field===field&&x.code===code),field+':'+JSON.stringify(r.rejected));
  }
 }
 for(const value of ['Signal','Signal Essay','article']){
  const d=data(1);d.topics[0].format=value;assert(!schemaValid(d));assert(assess(d).rejected[0].issues.some(x=>x.field==='format'&&x.code==='INVALID_VALUE'));
 }
});
test('safe diagnostics do not retain rejected payload, title, unexpected key names or sensitive field values',()=>{
 const d=data(1),secret='synthetic confidential value must not be stored';d.topics[0].title=secret;d.topics[0].format=secret;d.topics[0][secret]=secret;
 const r=assess(d),serialized=JSON.stringify(r.rejected);assert(!serialized.includes(secret));assert(!('title' in r.rejected[0]));
 assert(r.rejected[0].issues.some(x=>x.field==='proposal'&&x.code==='UNEXPECTED_FIELD'));
 assert.deepEqual(proposalFieldIssues(null),[{field:'proposal',code:'INVALID_TYPE'}]);
 assert.throws(()=>assess({topics:'bad',no_topics_reason:null}),e=>e instanceof ProposalValidationError&&e.issues[0].field==='topics');
});
test('recency alone does not make a generic or inconsequential subject newsworthy',()=>{
 for(const key of EDITORIAL_CHECKS.filter(k=>!k.startsWith('headline_'))){
  const d=data(1);d.topics[0].editorial_checks[key]=false;
  if(key==='specific_event')d.topics[0].what_happened='Technology changes society in many ways.';
  const r=assess(d);assert.equal(r.status,'failed');assert.equal(r.rejected[0].reason,'NOT_NEWSWORTHY');assert(r.rejected[0].issues.some(x=>x.field==='editorial_checks.'+key));assert.equal(r.recommendation,null);
 }
});
test('headline gate excludes assessed vague, misleading, unsupported or clickbait titles',()=>{
 for(const [headline,key]of [['The future changes everything','headline_clear'],['AI has solved every hiring problem','headline_accurate'],['A secret decision nobody can prove','headline_supported'],['You will never believe this!','headline_voice'],['An unexplained administrative circular','headline_relevant'],['A generic topic label','headline_engaging']]){
  const d=data(1);d.topics[0].title=headline;d.topics[0].editorial_checks[key]=false;
  assert.equal(assess(d).rejected[0].reason,'HEADLINE_QUALITY_NOT_MET');assert.equal(assess(d).recommendation,null);
 }
 const d=data(1);d.topics[0].alternative_title='Unsupported alternative';d.topics[0].editorial_checks.headline_supported=false;assert.equal(assess(d).status,'failed');
});
test('different supported journalistic headline forms are accepted without a question/template rule',()=>{
 const d=data();d.topics[0].alternative_title='Policy: how does access to services change for residents?' ;
 assert(schemaValid(d));const r=assess(d);assert.equal(r.status,'complete');assert.equal(r.topics.length,3);assert.equal(r.topics[1].title,d.topics[1].title);
});
test('one, two or three worthwhile proposals complete successfully, without padding a quota',()=>{
 for(const n of [1,2,3]){const r=assess(data(n));assert.equal(r.status,'complete');assert.equal(r.topics.length,n);assert.equal(r.recommendation.topic_index,0);assert(!r.diagnostics.includes('FEWER_THAN_THREE_CANDIDATES'));}
});
test('zero suitable topics is an explicit terminal editorial result, not fabricated candidates or ranking',()=>{
 const d=data(0);d.no_topics_reason='The researched developments have no sufficiently supported consequence for this readership.';
 assert(schemaValid(d));const r=assess(d);assert.equal(r.status,'empty');assert.deepEqual(r.topics,[]);assert.equal(r.recommendation,null);assert.equal(r.no_topics_reason,d.no_topics_reason);
 const missing=data(0);assert.equal(assess(missing).status,'failed');
 d.recommendation={topic_index:0,reason:'Cannot recommend a nonexistent topic'};assert.equal(assess(d).status,'failed');
});
test('calendar windows and justified expansion do not sort away a more consequential older event',()=>{
 const d=data(2);d.topics[1].event_date='2026-12-15';d.topics[1].publication_date='2026-12-15';
 assert.equal(assess(d).rejected[0].reason,'UNDECLARED_DATE_EXPANSION');d.topics[1].discovery_window='30_days';assert.equal(assess(d).rejected[0].reason,'UNJUSTIFIED_DATE_EXPANSION');
 d.topics[1].ongoing_relevance='Implementation begins this week and affects existing contracts.';d.recommendation={topic_index:1,reason:'Its larger consequence outweighs novelty.'};
 const r=assess(d);assert.equal(r.status,'complete');assert.equal(r.recommendation.topic_index,1);assert.equal(r.topics[1].recency_band,'expanded_30_days');assert.equal(r.topics[0].recency_band,'within_3_calendar_days');
 d.topics[1].event_date='2026-11-01';assert.equal(assess(d).rejected[0].issues[0].code,'STALE_DATE');
});
test('editorial approval never substitutes for actual tool/citation source provenance',()=>{
 const d=data(2);d.topics[0].source_urls=['https://unsupported.example/news'];const r=assess(d);
 assert.equal(r.status,'partial');assert.equal(r.rejected[0].reason,'UNVERIFIED_CITATION');assert.deepEqual(r.rejected[0].issues,[{field:'source_urls.0',code:'UNSUPPORTED_SOURCE'}]);assert.equal(r.recommendation,null);
 d.recommendation={topic_index:1,reason:'Supported retained event'};assert.equal(assess(d).recommendation.topic_index,0);
});
test('unknown editorial checks fail closed and malformed recommendations cannot fake a complete result',()=>{
 const d=data(1);delete d.topics[0].editorial_checks.impact;assert.equal(assess(d).rejected[0].reason,'INVALID_PROPOSAL');
 for(const rec of [null,{topic_index:9,reason:'bad index'},{topic_index:0,reason:'   '}]){const x=data(1);x.recommendation=rec;assert.equal(assess(x).status,'partial');assert.equal(assess(x).recommendation,null);}
});
test('single bounded Responses request includes editorial policy, supported strict constraints and no extra model cycle',async()=>{
 let calls=0;const d=data(2);
 const r=await proposeTopics({env:{NYRA_MODEL:'gpt-6.1-sol',OPENAI_API_KEY:'synthetic'},assignment:{language:'gr',direction:'Synthetic focus'},now:()=>now,signal:new AbortController().signal,fetcher:async(url,init)=>{
  calls++;assert.equal(url,'https://api.openai.com/v1/responses');const b=JSON.parse(init.body);
  assert.equal(b.store,false);assert.equal(b.max_tool_calls,8);assert.equal(b.max_output_tokens,5000);assert.equal(b.text.format.strict,true);assert.deepEqual(b.text.format.schema,PROPOSAL_SCHEMA);assert.deepEqual(b.tools,[{type:'web_search'}]);
  for(const phrase of ['72 hours','thirty days','not a keyword score','without a source quota','ZERO to THREE','strong informative headline','No drafting','Owner selection'])assert(b.instructions.includes(phrase),phrase);
  assert(b.instructions.includes(DISCOVERY_INSTRUCTIONS));return Response.json(output(d));
 }});
 assert.equal(calls,1);assert.equal(r.status,'complete');assert.equal(r.discovery_policy,DISCOVERY_POLICY);assert.equal(r.usage.input_tokens,100);
});
test('malformed structured JSON exposes a bounded field code, never the provider text or a retry',async()=>{
 let calls=0;const r=output(data(1));r.output[1].content[0].text='confidential malformed provider text';
 await assert.rejects(proposeTopics({env:{NYRA_MODEL:'gpt-6.1-sol',OPENAI_API_KEY:'synthetic'},assignment:{language:'gr'},now:()=>now,signal:new AbortController().signal,fetcher:async()=>{calls++;return Response.json(r);}}),e=>e instanceof ProposalValidationError&&JSON.stringify(e.issues)==='[{"field":"response","code":"INVALID_JSON"}]'&&!JSON.stringify(e).includes('confidential'));
 assert.equal(calls,1);
});

test('completed empty search can return zero suitable topics without inventing evidence; no other response gets this exception',async()=>{
 const d=data(0);d.no_topics_reason='No sufficiently supported development in the searched evidence.';
 const good=output(d);good.output[0].action={type:'search',query:'Synthetic current developments',sources:[]};let calls=0;
 const run=body=>proposeTopics({env:{NYRA_MODEL:'gpt-6.1-sol',OPENAI_API_KEY:'synthetic'},assignment:{language:'gr'},now:()=>now,signal:new AbortController().signal,fetcher:async()=>{calls++;return Response.json(body);}});
 const r=await run(good);assert.equal(r.status,'empty');assert.deepEqual(r.sources,[]);assert.equal(r.research_actions[0].type,'search');assert.equal(calls,1);
 for(const body of [(()=>{const b=structuredClone(good);b.output[0].status='failed';return b;})(),(()=>{const b=structuredClone(good);b.output.shift();return b;})(),(()=>{const b=structuredClone(good);b.status='incomplete';return b;})(),(()=>{const b=structuredClone(good);b.output[1].content[0].text=JSON.stringify(data(1));return b;})()])await assert.rejects(run(body),/RESEARCH_WITHOUT_SOURCES|MODEL_INCOMPLETE/);
 assert.equal(calls,5);
});
