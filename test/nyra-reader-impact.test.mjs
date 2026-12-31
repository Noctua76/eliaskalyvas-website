import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {assessProposals,DISCOVERY_POLICY,DISCOVERY_INSTRUCTIONS,PROPOSAL_SCHEMA,proposeTopics} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {supportedSources,searchResults} from './proposal-fixture.mjs';
import {readerTopics} from './fixtures/nyra-reader-preview.mjs';
const now=Date.parse('2026-12-30T12:00:00Z');
const sources=supportedSources(readerTopics.map(t=>({url:t.source_urls[0],title:'Synthetic source fixture'})));
sources[2].reader_evidence=[{call_id:'synthetic-search',text:'The training programme requires approval and applications are not yet open. If approved, eligible people will be able to apply.'}];
const data=topics=>({topics:structuredClone(topics),recommendation:{topic_index:topics.length?0:null,reason:topics.length?'A supported, practical reader consequence makes this the first choice.':null},no_topics_reason:topics.length?null:'No documented practical consequence yet.'});
const assess=d=>assessProposals(d,sources,{now});
const validate=new Ajv({allErrors:true}).compile(PROPOSAL_SCHEMA);
test('reader-first schema persists the Claude angle, a non-tech topic, and a conditional effect without padding',()=>{
 assert.equal(DISCOVERY_POLICY,'nyra-discovery-0.3');
 for(const count of [0,1,2,3]){
  const d=data(readerTopics.slice(0,count)),before=JSON.stringify(d);assert(validate(d),JSON.stringify(validate.errors));
  const r=assess(d);assert.equal(r.status,count?'complete':'empty');assert.equal(r.topics.length,count);assert.equal(JSON.stringify(d),before);
  if(count){assert.equal(r.topics[0].proposed_opening,d.topics[0].proposed_opening);assert.equal(r.recommendation.topic_index,0);}else assert.equal(r.recommendation,null);
 }
});
test('institutional/sector-only events remain outside the selectable shortlist and cannot be recommended',()=>{
 const d=data(readerTopics.slice(0,2));d.topics[0].impact_status='monitor';
 const r=assess(d);assert.equal(r.status,'partial');assert.equal(r.topics.length,1);assert.equal(r.topics[0].sector,'society');assert.equal(r.recommendation,null);
 assert.deepEqual(r.rejected[0].issues,[{field:'impact_status',code:'MONITOR_ONLY'}]);
 d.recommendation={topic_index:1,reason:'Already affects a daily expense.'};assert.equal(assess(d).recommendation.topic_index,0);
 const only=data([d.topics[0]]);assert.equal(assess(only).topics.length,0);assert.equal(assess(only).recommendation,null);
});
test('future impact must include its prerequisite in the reader sentence, and cannot be presented as current',()=>{
 const d=data([readerTopics[2]]);assert.equal(assess(d).status,'complete');
 d.topics[0].impact_condition=null;assert(assess(d).rejected[0].issues.some(i=>i.code==='REQUIRED_FOR_CONDITIONAL_IMPACT'));
 d.topics[0].impact_condition='Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις';d.topics[0].reader_importance='Οι άνεργοι μπορούν ήδη να κάνουν αίτηση.';
 assert(assess(d).rejected[0].issues.some(i=>i.code==='CONDITION_MUST_APPEAR_IN_READER_SENTENCE'));
 d.topics[0]=structuredClone(readerTopics[2]);d.topics[0].impact_status='current';
 assert(assess(d).rejected[0].issues.some(i=>i.code==='CONDITIONAL_IMPACT_CANNOT_BE_CURRENT'));
});
test('missing opening, unclear reader timing and unsupported openings fail with fixed field diagnostics',()=>{
 for(const [field,value,code] of [['proposed_opening',undefined,'REQUIRED'],['proposed_opening',' ','EMPTY'],['proposed_opening','x'.repeat(801),'TOO_LONG'],['impact_status','unclear','INVALID_VALUE']]){
  const d=data([readerTopics[0]]);d.topics[0][field]=value;assert(!validate(d));assert(assess(d).rejected[0].issues.some(i=>i.field===field&&i.code===code));
 }
 for(const key of ['reader_consequence','reader_timing_clear','opening_grounded']){
  const d=data([readerTopics[0]]);d.topics[0].editorial_checks[key]=false;
  assert.equal(assess(d).status,'failed');assert(assess(d).rejected[0].issues.some(i=>i.field==='editorial_checks.'+key));
 }
});
test('reader-first assessment cannot override source provenance or infer evidence from a familiar brand',()=>{
 const d=data([readerTopics[0]]);d.topics[0].source_urls=['https://unverified.invalid/claude'];
 assert.equal(assess(d).rejected[0].reason,'UNVERIFIED_CITATION');assert.equal(assess(d).recommendation,null);
});
test('the opening is part of the same single bounded discovery, never a new drafting call or paid retry',async()=>{
 let calls=0;
 const result=await proposeTopics({env:{NYRA_MODEL:'gpt-6.1-sol',OPENAI_API_KEY:'synthetic'},assignment:{language:'gr',direction:''},now:()=>now,signal:new AbortController().signal,fetcher:async(url,init)=>{
  calls++;assert.equal(url,'https://api.openai.com/v1/responses');const request=JSON.parse(init.body);
  assert.equal(request.max_tool_calls,8);assert.equal(request.max_output_tokens,5000);assert.equal(request.store,false);assert(request.instructions.includes(DISCOVERY_INSTRUCTIONS));
  for(const s of ['What changes for the person reading this?','same sentence','institutional/sector-only','ONE or TWO','ONE concise comparative sentence','Only explicit Owner selection'])assert(request.instructions.includes(s),s);
  return Response.json({status:'completed',usage:{input_tokens:100,output_tokens:100},output:[{type:'web_search_call',id:'fixture-search',status:'completed',action:{type:'search',sources},results:searchResults(sources)},{type:'message',content:[{type:'output_text',text:JSON.stringify(data(readerTopics.slice(0,2))),annotations:[]}]}]});
 }});
 assert.equal(calls,1);assert.equal(result.topics.length,2);assert.equal(result.usage.output_tokens,100);
});
