import test from 'node:test';
import assert from 'node:assert/strict';
import {assessProposals,proposeTopics,PROPOSAL_SCHEMA} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {readerEligibilityIssues,readerSelectable,bindReaderEvidence} from '../supabase/functions/nyra-api/lib/reader-eligibility.mjs';
import {parkingBorrowed,parkingMixedSource,openedTraining,generalClaimCases,sourceFor,boundCase} from './fixtures/nyra-claim-cases.mjs';
import {conditionalImpact,eligibilityData,searchResponse} from './fixtures/nyra-eligibility-cases.mjs';
const now=Date.parse('2026-12-30T12:00:00Z');
export const invalidClaimCases=[{topic:parkingBorrowed,sources:[parkingMixedSource]}, {topic:openedTraining,sources:[sourceFor(conditionalImpact)]}];
const assess=(topics,sources,index=0)=>assessProposals(eligibilityData(topics,index),sources,{now});
test('parking status cannot qualify bus fares in the same source, with complete binding fields and all-positive model checks',()=>{
 const t=parkingBorrowed;assert(Object.values(t.editorial_checks).every(Boolean));
 const errors=readerEligibilityIssues(t,[parkingMixedSource],{now});assert(errors.some(e=>e.field==='reader_claim.subject'&&e.code==='FACET_NOT_IN_CLAIM_EVIDENCE'));
 const r=assess([t],[parkingMixedSource]);assert.equal(r.topics.length,0);assert.equal(r.recommendation,null);
});
test('a headline announcing opened applications contradicts the supported future prerequisite',()=>{
 const r=assess([openedTraining],[sourceFor(conditionalImpact)]);assert.equal(r.topics.length,0);assert.equal(r.recommendation,null);
 assert(r.rejected[0].issues.some(e=>e.field==='title'&&e.code==='CONTRADICTS_REQUIRED_CONDITION'));
});
test('current, scheduled and conditional claims across health, energy, work, education and privacy remain eligible',()=>{
 for(const t of generalClaimCases){const r=assess([t],[sourceFor(t)]);assert.equal(r.status,'complete',JSON.stringify(r.rejected));assert.equal(r.topics.length,1);assert.equal(r.recommendation.topic_index,0);}
 assert(PROPOSAL_SCHEMA.properties.topics.items.properties.impact_status.enum.includes('scheduled'));
});
test('unrelated operative, pending or no-decision statements neither qualify nor disqualify another claim',()=>{
 for(const t of generalClaimCases){
  const s=sourceFor(t);s.reader_evidence[0].text='Parking fees took effect today. '+s.reader_evidence[0].text+' The parking proposal requires approval. No decision was made about another levy.';
  assert(readerSelectable(t,[s],{now}),t.title);
 }
});
test('a status from another sentence or coordinated measure cannot be combined into one witness',()=>{
 const t=structuredClone(generalClaimCases[0]),s=sourceFor(t);
 for(const text of ['The parking charge is now available today for eligible patients with reduced charges. Prescription fees were discussed.', 'The parking charge is now available today for eligible patients with reduced charges and prescription fees were discussed.']){
  s.reader_evidence[0].text=text;t.reader_claim.quote=text;
  assert.equal(readerSelectable(t,[s],{now}),false);
 }
});
test('wrong audience, effect or effective time fails the same evidence binding rule in every sector',()=>{
 for(const base of generalClaimCases)for(const facet of ['subject','change','audience','when']){
  const t=structuredClone(base);t.reader_claim[facet]='an unsupported different value';const r=assess([t],[sourceFor(base)]);
  assert.equal(r.topics.length,0,base.event_key+facet);assert.equal(r.recommendation,null);assert(r.rejected[0].issues.some(e=>e.field==='reader_claim.'+facet));
 }
});
test('a fabricated, cherry-picked or wrong-URL quote cannot create support, including model-copied evidence',()=>{
 const base=generalClaimCases[0];
 for(const mutate of [t=>t.reader_claim.quote='A fabricated source sentence',t=>t.reader_claim.quote=t.reader_claim.quote.slice(4),t=>t.reader_claim.source_url='https://unverified.invalid',t=>delete t.reader_claim]){
  const t=structuredClone(base);mutate(t);assert.equal(assess([t],[sourceFor(base)]).topics.length,0);
 }
 const output=searchResponse(eligibilityData([base]));output.output[0].results=[];output.output[1].content[0].text=JSON.stringify({...eligibilityData([base]),reader_evidence:[sourceFor(base)]});
 assert.equal(readerSelectable(base,bindReaderEvidence(output,[{url:base.source_urls[0]}]),{now}),false);
});
test('a contradiction in any main card field excludes selection/recommendation across future themes and wording',()=>{
 for(const base of generalClaimCases.filter(t=>t.impact_status!=='current'))for(const field of ['title','proposed_opening','what_happened','reader_importance']){
  const t=structuredClone(base);t[field]=`${t.reader_claim.subject} opened: already available to everyone.`;
  const r=assess([t],[sourceFor(base)]);assert.equal(r.topics.length,0);assert.equal(r.recommendation,null);assert(r.rejected[0].issues.some(e=>e.field===field));
 }
 const t=structuredClone(generalClaimCases[3]);t.title=t.title+' — 2029-01-15';assert(readerEligibilityIssues(t,[sourceFor(generalClaimCases[3])],{now}).some(e=>e.code==='CARD_TIME_NOT_BOUND_TO_CLAIM'));
});
test('future evidence cannot be relabelled current or a past date labelled scheduled',()=>{
 const t=structuredClone(generalClaimCases[3]);t.impact_status='current';assert.equal(readerSelectable(t,[sourceFor(generalClaimCases[3])],{now}),false);
 const old=boundCase({status:'scheduled',when:'2020-01-15'});assert.equal(readerSelectable(old,[sourceFor(old)],{now}),false);
});
test('a conflicting assertion about the same subject/effect is not ignored',()=>{
 const t=generalClaimCases[0],s=sourceFor(t);s.reader_evidence[0].text+=` ${t.reader_claim.subject} with ${t.reader_claim.change} requires approval.`;
 assert(readerEligibilityIssues(t,[s],{now}).some(e=>e.code==='CONFLICTING_CLAIM_EVIDENCE'));
});
test('conflicts in another linked source veto the same claim, while malformed optional observations cannot throw',()=>{
 for(const base of generalClaimCases){
  const t=structuredClone(base),other={url:'https://second.invalid/observation',reader_evidence:[{call_id:'search-other',text:`${t.reader_claim.subject} with ${t.reader_claim.change} is not available.`}]};t.source_urls.push(other.url);
  assert(readerEligibilityIssues(t,[sourceFor(base),other],{now}).some(e=>e.code==='CONFLICTING_CLAIM_EVIDENCE'));
  other.reader_evidence={text:'not an array'};assert.equal(readerSelectable(t,[sourceFor(base),other],{now}),true);
 }
});
test('one existing mocked discovery reuses evidence and accounts usage while rejecting the recommended bad claim',async()=>{
 const good=generalClaimCases[0],d=eligibilityData([parkingBorrowed,good],0),out=searchResponse(d);out.output[0].action.sources.push({url:good.source_urls[0]});out.output[0].results.push({type:'text_result',url:good.source_urls[0],snippet:good.reader_claim.quote});out.output[0].action.sources.push({url:parkingMixedSource.url});out.output[0].results.push({type:'text_result',url:parkingMixedSource.url,snippet:parkingMixedSource.reader_evidence[0].text});let calls=0;
 const r=await proposeTopics({env:{NYRA_MODEL:'gpt-6.1-sol',OPENAI_API_KEY:'synthetic'},assignment:{language:'gr'},now:()=>now,signal:new AbortController().signal,fetcher:async(url,init)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');const b=JSON.parse(init.body);assert.equal(b.max_tool_calls,8);assert.equal(b.max_output_tokens,5000);assert.equal(b.text.format.schema.properties.topics.items.required.includes('reader_claim'),true);return Response.json(out);}});
 assert.equal(calls,1);assert.equal(r.topics.length,1);assert.equal(r.recommendation,null);assert.deepEqual(r.usage,{input_tokens:100,output_tokens:100});
});
