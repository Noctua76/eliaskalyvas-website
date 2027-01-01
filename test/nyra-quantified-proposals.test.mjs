import test from 'node:test';
import assert from 'node:assert/strict';
import {assessProposals,proposeTopics} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {readerEligibilityIssues,readerSelectable} from '../supabase/functions/nyra-api/lib/reader-eligibility.mjs';
import {quantifiedFailures,quantifiedParaphrases} from './fixtures/nyra-quantified-cases.mjs';
import {eligibilityData} from './fixtures/nyra-eligibility-cases.mjs';
const now=Date.parse('2026-12-30T12:00:00Z');
for(const {name,field,topic,sources} of quantifiedFailures)test(`quantitative/date/full-summary rule: ${name}`,()=>{
 const before=JSON.stringify(topic);assert(Object.values(topic.editorial_checks).every(Boolean));
 const r=assessProposals(eligibilityData([topic],0),sources,{now});assert.equal(r.topics.length,0);assert.equal(r.recommendation,null);
 assert(readerEligibilityIssues(topic,sources,{now}).some(i=>i.field===field),JSON.stringify(r.rejected));assert.equal(readerSelectable(topic,sources,{now}),false);assert.equal(JSON.stringify(topic),before);
});
test('bound numeric paraphrases and definite or genuinely conditional dates remain eligible',()=>{
 for(const {topic,sources}of quantifiedParaphrases){const r=assessProposals(eligibilityData([topic],0),sources,{now});assert.equal(r.status,'complete',JSON.stringify({title:topic.title,rejected:r.rejected}));assert.equal(r.recommendation.topic_index,0);}
});
test('an uncertain provider amount cannot be laundered into the primary claim or supporting quote',()=>{
 const {topic:base,sources}=quantifiedParaphrases[0];
 for(const mutate of [t=>t.reader_claim.change='lower bills by 20%',t=>t.reader_claim.quote=t.reader_claim.quote.replace('10%','10€'),t=>t.reader_importance=t.reader_importance.replace('10%','20%')]){
  const t=structuredClone(base);mutate(t);assert.equal(readerSelectable(t,sources,{now}),false);
 }
});
test('one mocked discovery accounts for a rejected numeric recommendation, without search replay or drafting',async()=>{
 const bad=quantifiedFailures.find(c=>c.name==='percentage-borrowed-from-fee'),good=quantifiedParaphrases.find(c=>c.topic.reader_claim.source_url===bad.topic.reader_claim.source_url),d=eligibilityData([bad.topic,good.topic],0),sources=good.sources;let calls=0;
 const response={status:'completed',usage:{input_tokens:100,output_tokens:100},output:[{type:'web_search_call',id:'numeric-source',status:'completed',action:{type:'search',sources:sources.map(({url})=>({url}))},results:sources.flatMap(s=>s.reader_evidence.map(e=>({type:'text_result',url:s.url,snippet:e.text})))},{type:'message',content:[{type:'output_text',text:JSON.stringify(d),annotations:[]}]}]};
 const r=await proposeTopics({env:{NYRA_MODEL:'gpt-6.1-sol',OPENAI_API_KEY:'synthetic'},assignment:{language:'gr'},now:()=>now,signal:new AbortController().signal,fetcher:async(url,init)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');const b=JSON.parse(init.body);assert.equal(b.max_tool_calls,8);assert.equal(b.max_output_tokens,5000);assert.equal(b.store,false);return Response.json(response);}});
 assert.equal(calls,1);assert.equal(r.topics.length,1);assert.equal(r.recommendation,null);assert.deepEqual(r.usage,{input_tokens:100,output_tokens:100});
});
