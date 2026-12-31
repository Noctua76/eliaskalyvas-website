// Synthetic editorial assessments; no factual claims or live provider calls.
import {EDITORIAL_CHECKS} from '../supabase/functions/nyra-api/lib/proposals.mjs';
export const judged=t=>({why_significant:'A consequential change to an actual public decision.',who_affected:'Workers and businesses affected by the decision.',headline_rationale:'States the event clearly and connects it to a reader consequence without exaggeration.',impact_status:'current',impact_condition:null,proposed_opening:'What changes for people affected by this decision? The announced process makes their next step clearer.',alternative_title:null,ongoing_relevance:null,editorial_checks:Object.fromEntries(EDITORIAL_CHECKS.map(k=>[k,true])),...t});
export const shortlist=(topics,recommendation)=>({topics:topics.map(judged),recommendation,no_topics_reason:null});
// Explicit synthetic snippets. A URL/title alone is deliberately insufficient.
export const supportedSources=sources=>sources.map(s=>({...s,reader_evidence:[{call_id:'synthetic-search',text:'The new policy took effect today. The new rights change access to services for residents.'}]}));
export const searchResults=sources=>sources.flatMap(s=>(s.reader_evidence||supportedSources([s])[0].reader_evidence).map(e=>({type:'text_result',url:s.url,snippet:e.text})));
