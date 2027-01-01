import test from 'node:test';
import assert from 'node:assert/strict';
import {assessProposals,proposeTopics} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {bindReaderEvidence,readerEligibilityIssues,readerSelectable} from '../supabase/functions/nyra-api/lib/reader-eligibility.mjs';
import {boundCase,sourceFor} from './fixtures/nyra-claim-cases.mjs';
import {meeting,falseAvailability,directImpact,conditionalImpact,eligibilitySources,eligibilityData,searchResponse} from './fixtures/nyra-eligibility-cases.mjs';
const now=Date.parse('2026-12-30T12:00:00Z');
const assess=d=>assessProposals(d,eligibilitySources,{now});
for(const [name,bad]of [['discussion-only meeting',meeting],['conditional promise contradicted by already-available wording',falseAvailability]]){
 test(`${name}: positive model checks and a recommended index cannot grant eligibility`,()=>{
  assert(Object.values(bad.editorial_checks).every(Boolean));
  const d=eligibilityData([bad,directImpact],0),before=JSON.stringify(d),r=assess(d);
  assert.equal(r.topics.length,1);assert.equal(r.topics[0].event_key,directImpact.event_key);assert.equal(r.recommendation,null);
  assert.equal(r.rejected[0].input_index,0);assert.equal(r.rejected[0].reason,'READER_IMPACT_NOT_READY');assert.equal(JSON.stringify(d),before);
  const only=assess(eligibilityData([bad],0));assert.equal(only.topics.length,0);assert.equal(only.recommendation,null);
  assert.equal(readerSelectable(bad,eligibilitySources),false);
 });
}
test('a documented current effect and a properly governed future effect remain selectable and recommendable',()=>{
 for(const t of [directImpact,conditionalImpact]){const r=assess(eligibilityData([t]));assert.equal(r.status,'complete');assert.equal(r.topics.length,1);assert.equal(r.recommendation.topic_index,0);assert(readerSelectable(t,eligibilitySources));}
 const r=assess(eligibilityData([falseAvailability,directImpact],1));assert.equal(r.recommendation.topic_index,0);assert.equal(r.topics[0].input_index,1);
});
test('a condition mentioned later or contradicted in title/opening/summary cannot govern the promise',()=>{
 for(const field of ['title','alternative_title','reader_importance','proposed_opening','what_happened','why_now']){
  const t=structuredClone(conditionalImpact);t[field]=(field==='reader_importance'?t.impact_condition+', ':'')+'Οι ενδιαφερόμενοι μπορούν ήδη να υποβάλουν αίτηση ανεξάρτητα από την έγκριση.';
  const r=assess(eligibilityData([t]));assert.equal(r.topics.length,0,field);assert.equal(r.recommendation,null);assert(r.rejected[0].issues.some(i=>i.field===field),field);
 }
 const late=structuredClone(conditionalImpact);late.reader_importance='Οι ενδιαφερόμενοι μπορούν ήδη να κάνουν αίτηση. '+late.impact_condition;
 assert(readerEligibilityIssues(late,eligibilitySources).some(i=>i.code==='CONDITION_DOES_NOT_GOVERN_PROMISE'));
});
test('discussion without an operative outcome is excluded even without an explicit no-decision sentence',()=>{
 const sources=structuredClone(eligibilitySources),t=structuredClone(meeting);const quote='The council discussed bus fares for commuters today with possible cheaper travel';sources[0].reader_evidence[0].text=quote;t.reader_claim={subject:'bus fares',change:'cheaper travel',audience:'commuters',when:'today',source_url:t.source_urls[0],quote};
 assert(readerEligibilityIssues(t,sources).some(i=>i.code==='OPERATIVE_READER_EFFECT_NOT_ESTABLISHED'));
});
test('URLs, titles, model JSON and failed/incomplete tool results cannot fabricate source evidence',()=>{
 const d=eligibilityData([directImpact]),response=searchResponse(d),plain=eligibilitySources.map(({url,title})=>({url,title}));
 assert(readerEligibilityIssues(directImpact,plain).some(i=>i.code==='READER_EFFECT_EVIDENCE_UNAVAILABLE'));
 for(const missing of [undefined,null,{},'not sources'])assert.equal(readerSelectable(directImpact,missing),false);
 for(const mutate of [r=>r.output[0].status='failed',r=>delete r.output[0].results,r=>r.output[0].results.forEach(x=>x.type='image_result'),r=>r.output[0].results.forEach(x=>x.url='https://unverified.invalid'),r=>r.output[0].results.forEach(x=>delete x.snippet)]){
  const r=structuredClone(response);mutate(r);assert.equal(readerSelectable(directImpact,bindReaderEvidence(r,plain)),false);
 }
 const copied=structuredClone(response);delete copied.output[0].results;copied.output[0].action.sources=eligibilitySources;copied.output[1].content[0].text=JSON.stringify({...d,reader_evidence:eligibilitySources});
 assert.equal(readerSelectable(directImpact,bindReaderEvidence(copied,plain)),false);
 const long=structuredClone(response);long.output[0].results[1].snippet='The policy took effect. '+'x'.repeat(2500)+' No decision was made.';
 assert.equal(readerSelectable(directImpact,bindReaderEvidence(long,plain)),false);
});
test('English conditional phrasing is checked as a governed consequence, including safe negative explanations',()=>{
 const t=boundCase({subject:'training applications',change:'free training',audience:'eligible people',status:'conditional',condition:'If approval is granted and applications open',id:'english-training'});t.proposed_opening='When could training applications open? This does not mean you can already apply.';
 const sources=[sourceFor(t)];assert.equal(readerSelectable(t,sources),true);
 t.reader_importance=t.impact_condition+', people can already apply regardless of approval.';assert.equal(readerSelectable(t,sources),false);
});
test('actual text_result snippets are reused in one mocked Responses call with unchanged metering and no retry/drafting',async()=>{
 const d=eligibilityData([meeting,falseAvailability,directImpact],0);let calls=0;
 const r=await proposeTopics({env:{OPENAI_API_KEY:'synthetic',NYRA_MODEL:'gpt-6.1-sol'},assignment:{language:'gr'},now:()=>now,signal:new AbortController().signal,fetcher:async(url,init)=>{
  calls++;assert.equal(url,'https://api.openai.com/v1/responses');const request=JSON.parse(init.body);assert.deepEqual(request.include,['web_search_call.action.sources','web_search_call.results']);assert.equal(request.max_tool_calls,8);assert.equal(request.max_output_tokens,5000);return Response.json(searchResponse(d));
 }});
 assert.equal(calls,1);assert.equal(r.topics.length,1);assert.equal(r.recommendation,null);assert.deepEqual(r.usage,{input_tokens:100,output_tokens:100});assert.equal(r.rejected.length,2);
 assert(r.sources.every(s=>Array.isArray(s.reader_evidence)));assert.equal(r.research_actions.length,1);
});
