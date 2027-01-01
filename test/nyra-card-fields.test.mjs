import test from 'node:test';
import assert from 'node:assert/strict';
import {assessProposals,proposeTopics} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {readerEligibilityIssues,readerSelectable} from '../supabase/functions/nyra-api/lib/reader-eligibility.mjs';
import {fieldFailures,fieldParaphrases} from './fixtures/nyra-card-field-cases.mjs';
import {eligibilityData} from './fixtures/nyra-eligibility-cases.mjs';
const now=Date.parse('2026-12-30T12:00:00Z');
for(const {name,field,topic,sources} of fieldFailures)test(`independent field check: ${name}, with correct reader importance and positive model flags`,()=>{
 assert(Object.values(topic.editorial_checks).every(Boolean));
 const baseline=structuredClone(topic);assert(topic.reader_importance.includes(topic.reader_claim.audience));
 const issues=readerEligibilityIssues(topic,sources,{now});assert(issues.some(i=>i.field===field),JSON.stringify(issues));
 const result=assessProposals(eligibilityData([topic],0),sources,{now});assert.equal(result.topics.length,0);assert.equal(result.recommendation,null);
 assert.equal(readerSelectable(topic,sources,{now}),false);assert.deepEqual(topic,baseline);
});
test('source-consistent GR/EN paraphrases preserve effect, audience, effective time and pending prerequisites',()=>{
 for(const {topic,sources}of fieldParaphrases){const r=assessProposals(eligibilityData([topic],0),sources,{now});assert.equal(r.status,'complete',JSON.stringify({title:topic.title,rejected:r.rejected}));assert.equal(r.topics.length,1);assert.equal(r.recommendation.topic_index,0);}
});
test('each field independently rejects unsupported audience, polarity, timing and certainty; a good neighbour never covers it',()=>{
 for(const {topic:good,sources}of fieldParaphrases)for(const field of ['title','proposed_opening','what_happened']){
  const topic=structuredClone(good);topic[field]=good.reader_claim.subject+' — a guaranteed benefit for astronauts tomorrow.';
  assert.equal(readerSelectable(topic,sources,{now}),false,field);assert(readerEligibilityIssues(topic,sources,{now}).some(i=>i.field===field));
 }
});
test('a single mocked Responses request retains costs and sources, excludes a bad recommendation and never retries or drafts',async()=>{
 const bad=fieldFailures[1],good=fieldParaphrases[0],sources=[...bad.sources,...good.sources],d=eligibilityData([bad.topic,good.topic],0);let calls=0;
 const response={status:'completed',usage:{input_tokens:100,output_tokens:100},output:[{type:'web_search_call',id:'search-fields',status:'completed',action:{type:'search',sources:sources.map(({url})=>({url}))},results:sources.flatMap(s=>s.reader_evidence.map(e=>({type:'text_result',url:s.url,snippet:e.text})))},{type:'message',content:[{type:'output_text',text:JSON.stringify(d),annotations:[]}]}]};
 const r=await proposeTopics({env:{NYRA_MODEL:'gpt-6.1-sol',OPENAI_API_KEY:'synthetic'},assignment:{language:'gr'},now:()=>now,signal:new AbortController().signal,fetcher:async(url,init)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');const b=JSON.parse(init.body);assert.equal(b.max_tool_calls,8);assert.equal(b.max_output_tokens,5000);assert.equal(b.store,false);return Response.json(response);}});
 assert.equal(calls,1);assert.equal(r.topics.length,1);assert.equal(r.recommendation,null);assert.deepEqual(r.usage,{input_tokens:100,output_tokens:100});
});
