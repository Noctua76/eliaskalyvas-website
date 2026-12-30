// Synthetic editorial assessments; no factual claims or live provider calls.
import {EDITORIAL_CHECKS} from '../supabase/functions/nyra-api/lib/proposals.mjs';
export const judged=t=>({why_significant:'A consequential change to an actual public decision.',who_affected:'Workers and businesses affected by the decision.',headline_rationale:'States the event clearly and connects it to a reader consequence without exaggeration.',alternative_title:null,ongoing_relevance:null,editorial_checks:Object.fromEntries(EDITORIAL_CHECKS.map(k=>[k,true])),...t});
export const shortlist=(topics,recommendation)=>({topics:topics.map(judged),recommendation,no_topics_reason:null});
