import test from 'node:test';
import assert from 'node:assert/strict';
import {DISCOVERY_INSTRUCTIONS,EDITORIAL_SCOPE_INSTRUCTIONS,EDITORIAL_SCOPE_POLICY,assessProposals,proposeTopics} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {readerSelectable} from '../supabase/functions/nyra-api/lib/reader-eligibility.mjs';
import {searchResults} from './proposal-fixture.mjs';
import {scopeExamples,outsideScope,scopeSources,scopeData} from './fixtures/nyra-editorial-scope.mjs';
const now=Date.parse('2026-12-30T12:00:00Z');
test('editorial instructions rank technology then business, with society dependent on a substantive link',()=>{
 const s=EDITORIAL_SCOPE_INSTRUCTIONS;
 assert(s.indexOf('1. TECHNOLOGY FIRST')<s.indexOf('2. BUSINESS AND PROFESSIONAL DEVELOPMENT'));
 assert(s.indexOf('2. BUSINESS AND PROFESSIONAL DEVELOPMENT')<s.indexOf('3. SOCIETY ONLY WITH A SUBSTANTIVE CONNECTION'));
 for(const phrase of ['not mandatory for this second axis','not independent coverage lanes','Do not manufacture a technology connection','signals_fit=false','before selection','keyword score, rigid quota or automatic sector sort'])assert(s.includes(phrase),phrase);
 assert(DISCOVERY_INSTRUCTIONS.includes(s));
 assert(!DISCOVERY_INSTRUCTIONS.includes('Search economy, technology, AI, entrepreneurship, investment, society, politics, education and work;'));
});
test('scope permits harmful and beneficial developments, both geographies, and source-bound local relevance',()=>{
 for(const phrase of ['BOTH opportunities AND negative impacts','digital exclusion','employment barriers','not recast harm as a benefit','GREECE AND INTERNATIONAL','For a Greek story','For an international story','only when the evidence supports','overseas rule or opportunity already applies in Greece','same existing evidence','Owner direction stays inside this scope'])assert(EDITORIAL_SCOPE_INSTRUCTIONS.includes(phrase),phrase);
});
for(const topic of scopeExamples)test(`retains a source-supported synthetic ${topic.event_key} without a positive-angle or technology-keyword quota`,()=>{
 const sources=scopeSources([topic]),before=JSON.stringify(topic),r=assessProposals(scopeData([topic]),sources,{now});
 assert.equal(r.status,'complete',JSON.stringify(r.rejected));assert.equal(r.topics.length,1);assert.equal(r.topics[0].why_significant,topic.why_significant);
 assert.equal(r.editorial_scope_policy,EDITORIAL_SCOPE_POLICY);assert.equal(readerSelectable(topic,sources,{now}),true);assert.equal(JSON.stringify(topic),before);
});
test('negative scope verdict excludes recommendation and selection despite valid reader/source evidence',()=>{
 for(const topic of outsideScope){
  const sources=scopeSources([topic]),before=JSON.stringify(topic),r=assessProposals(scopeData([topic]),sources,{now});
  assert.equal(r.status,'failed');assert.equal(r.topics.length,0);assert.equal(r.recommendation,null);
  assert(r.rejected[0].issues.some(i=>i.field==='editorial_checks.signals_fit'));
  assert.equal(readerSelectable(topic,sources,{now}),false);assert.equal(JSON.stringify(topic),before);
 }
});
test('preserves a substantive business recommendation rather than mechanically sorting technology first',()=>{
 const topics=[scopeExamples[0],scopeExamples[2]],r=assessProposals(scopeData(topics,1),scopeSources(topics),{now});
 assert.equal(r.status,'complete');assert.equal(r.recommendation.topic_index,1);assert.equal(r.topics[1].sector,'entrepreneurship');
});
test('filtering an unrelated model recommendation never substitutes a different topic, and zero to three remains valid',()=>{
 const topics=[outsideScope[0],scopeExamples[1]],r=assessProposals(scopeData(topics,0),scopeSources(topics),{now});
 assert.equal(r.topics.length,1);assert.equal(r.topics[0].input_index,1);assert.equal(r.recommendation,null);
 for(const n of [0,1,2,3]){const ts=scopeExamples.slice(0,n),v=assessProposals(scopeData(ts),scopeSources(ts),{now});assert.equal(v.status,n?'complete':'empty');assert.equal(v.topics.length,n);}
});
test('a positive thematic verdict never substitutes for source provenance or conditional timing',()=>{
 const t=structuredClone(scopeExamples[0]);t.source_urls=['https://unverified.invalid/story'];
 assert.equal(assessProposals(scopeData([t]),scopeSources([scopeExamples[0]]),{now}).rejected[0].reason,'UNVERIFIED_CITATION');
 const future=structuredClone(scopeExamples[4]);future.title='Digital skills programme: applications opened';
 const r=assessProposals(scopeData([future]),scopeSources([scopeExamples[4]]),{now});assert.equal(r.topics.length,0);assert.equal(r.recommendation,null);
});
test('the policy and visible rationale use one mocked discovery request, unchanged accounting and no writing/retry cycle',async()=>{
 const topics=[outsideScope[0],scopeExamples[1],scopeExamples[2]],sources=scopeSources(topics);let calls=0;
 const result=await proposeTopics({env:{NYRA_MODEL:'gpt-6.1-sol',OPENAI_API_KEY:'synthetic-only'},assignment:{language:'gr',direction:'Synthetic focus'},now:()=>now,signal:new AbortController().signal,fetcher:async(url,init)=>{
  calls++;assert.equal(url,'https://api.openai.com/v1/responses');const b=JSON.parse(init.body);
  assert(b.instructions.includes(EDITORIAL_SCOPE_INSTRUCTIONS));assert.equal(b.max_tool_calls,8);assert.equal(b.max_output_tokens,5000);assert.equal(b.store,false);assert.equal(b.text.format.strict,true);
  return Response.json({status:'completed',usage:{input_tokens:121,output_tokens:57},output:[{id:'scope-fixture',type:'web_search_call',status:'completed',action:{type:'search',sources},results:searchResults(sources)},{type:'message',content:[{type:'output_text',text:JSON.stringify(scopeData(topics,0)),annotations:[]}]}]});
 }});
 assert.equal(calls,1);assert.equal(result.topics.length,2);assert.equal(result.recommendation,null);assert.deepEqual(result.usage,{input_tokens:121,output_tokens:57});
 assert.equal(result.editorial_scope_policy,EDITORIAL_SCOPE_POLICY);assert.equal(result.topics[0].why_significant,scopeExamples[1].why_significant);
});
