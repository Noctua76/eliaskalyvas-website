// Synthetic editorial assessments; no factual claims or live provider calls.
import {EDITORIAL_CHECKS} from '../supabase/functions/nyra-api/lib/proposals.mjs';
export const genericQuote='The policy provides access to services for residents today as it is now available';
export const genericClaim=url=>({subject:'policy',change:'access to services',audience:'residents',when:'today',source_url:url,quote:genericQuote});
export const judged=t=>{
 const custom=Object.hasOwn(t,'reader_claim');
 const value={why_significant:'A consequential change to an actual public decision.',who_affected:'residents',headline_rationale:'States the event clearly and connects it to a reader consequence without exaggeration.',impact_status:'current',impact_condition:null,proposed_opening:'What does the policy change for residents?',alternative_title:null,ongoing_relevance:null,editorial_checks:Object.fromEntries(EDITORIAL_CHECKS.map(k=>[k,true])),...t};
 if(!custom){
  value.reader_claim=genericClaim(t.source_urls?.[0]);
  if(value.title){const n=Number((t.event_key||t.title).match(/(\d+)\D*$/)?.[1]||0)%3;value.title=['Policy: what changes for residents?','How does the policy affect access to services for residents?','Policy: residents get access to services today'][n];}
  if(value.what_happened){const n=Number((t.event_key||t.title).match(/(\d+)\D*$/)?.[1]||0)%3;value.what_happened=[genericQuote+'.','Residents have access to services through the policy today.','The policy is now available for residents with access to services today.'][n];}
  if(value.reader_importance)value.reader_importance='The policy provides residents access to services today.';
  if(value.why_now)value.why_now='The policy provides residents access to services today.';
 }
 return value;
};
export const shortlist=(topics,recommendation)=>({topics:topics.map(t=>Object.hasOwn(t,'reader_claim')?t:judged(t)),recommendation,no_topics_reason:null});
export const supportedSources=sources=>sources.map(s=>({...s,reader_evidence:[{call_id:'synthetic-search',text:genericQuote+'.'}]}));
export const searchResults=sources=>sources.flatMap(s=>(s.reader_evidence||supportedSources([s])[0].reader_evidence).map(e=>({type:'text_result',url:s.url,snippet:e.text})));
