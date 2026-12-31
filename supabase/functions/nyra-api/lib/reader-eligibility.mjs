import {sourceIndex,sourceURLKey} from './source-url.mjs';

export const READER_ELIGIBILITY_POLICY='nyra-reader-eligibility-0.1';
const fold=s=>(typeof s==='string'?s:'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/gu,' ').trim();
const issue=(field,code)=>({field,code});

// Only snippets actually returned by completed web-search calls may supply this
// evidence. Message JSON, titles, model booleans and URLs alone are not evidence
// of a practical change. No fetch, provider call or fallback retrieval occurs.
export function bindReaderEvidence(response,sources){
 const allowed=sourceIndex(sources),records=new Map(),incomplete=new Set();
 for(const call of (response.output||[]).slice(0,100)){
  if(call.type!=='web_search_call'||call.status!=='completed'||typeof call.id!=='string')continue;
  for(const result of (Array.isArray(call.results)?call.results:[]).slice(0,60)){
   const key=sourceURLKey(result.url);
   if(result.type!=='text_result'||!allowed.has(key)||typeof result.snippet!=='string'||!result.snippet.trim())continue;
   const entries=records.get(key)||[];
   if(entries.length>=4||result.snippet.length>2400){incomplete.add(key);continue;}
   entries.push({call_id:call.id.slice(0,200),text:result.snippet});
   records.set(key,entries);
  }
 }
 return sources.map(s=>({...s,reader_evidence:records.get(sourceURLKey(s.url))||[],reader_evidence_incomplete:incomplete.has(sourceURLKey(s.url))}));
}

// Conservative GR/EN contradiction and operative-status checks, not a semantic
// truth oracle or a newsworthiness keyword score. Unclear/unsupported evidence
// stays unselectable; a model's positive self-assessment cannot override this.
const noDecision=/\b(?:no decision|discussion only|no practical (?:effect|impact)|no documented (?:effect|impact))\b|(?:χωρις (?:να ληφθει |να λαβει )?αποφαση|δεν (?:εληφθη|ληφθηκε|ληφθει) αποφαση|μονο συζητηση|δεν αποφασισ|χωρις (?:πρακτικ|τεκμηριωμεν).*?(?:επιπτωσ|συνεπει)|ουτε τεκμηριωθηκε συνεπεια)/u;
const pending=/\b(?:pending approval|requires? approval|subject to approval|not yet approved|applications? (?:are |is )?not (?:yet )?open)\b|(?:χρειαζεται πρωτα εγκριση|χρειαζεται εγκριση|εκκρεμει.*εγκριση|δεν εχει ακομη εγκριθει|αιτησεις δεν ειναι (?:ακομη )?διαθεσιμες|δεν εχουν ανοιξει οι αιτησεις)/u;
const operative=/\b(?:took effect|in force|now available|is available|are available|is collecting|collects|can challenge|enacted|entered into effect)\b|(?:τεθηκε σε ισχυ|τεθηκαν σε ισχυ|ισχυει (?:ηδη|απο)|εφαρμοζεται ηδη|ειναι (?:ηδη )?διαθεσιμ|πληρωνουν λιγοτερα|συλλεγει στοιχεια|δικαιουνται ηδη)/u;
const tentative=/\b(?:discuss|debate|consider|propos|might|could|if approved)\w*\b|(?:συζητ|εξεταζ|προτειν|προταθηκε|αν εγκριθει|θα μπορουσ)/u;
const negated=/\b(?:not|never|cannot|no longer|does not mean)\b|(?:δεν |μην |ουτε |χωρις )/u;
const bypass=/\b(?:regardless of|irrespective of|without (?:the )?approval|approval is not required)\b|(?:ανεξαρτητα απο|ασχετα απο|χωρις (?:να χρειαζεται |την )?εγκριση|δεν χρειαζεται εγκριση)/u;
const availableNow=/\b(?:can already (?:apply|submit)|can (?:apply|submit) (?:right )?now|apply now|applications? (?:are |is )?(?:already )?open|(?:already|now) available)\b|(?:μπορ[^.!?;]{0,55}ηδη[^.!?;]{0,55}(?:αιτηση|αιτησεις|υποβαλ)|(?:ηδη|τωρα)[^.!?;]{0,40}(?:διαθεσιμ|ανοιχτες αιτησεις)|υποβαλ[^.!?;]{0,30}αιτηση[^.!?;]{0,25}(?:ηδη|τωρα))/u;
const sentences=text=>fold(text).split(/[.!?;\n]+/u).map(s=>s.trim()).filter(Boolean);
function promisedUnconditionally(text){
 return sentences(text).some(s=>{
  if(bypass.test(s))return true;
  // "If applications open, ..." describes a prerequisite, not present access.
  // Inspect its consequent; an "already apply" claim there is still rejected.
  const comma=s.indexOf(','),claim=/^(?:if |αν |εφοσον |οταν )/u.test(s)&&comma>=0?s.slice(comma+1):s;
  return availableNow.test(claim)&&!negated.test(claim.slice(0,claim.search(availableNow)));
 });
}
function governedConsequence(t){
 const condition=fold(t.impact_condition).replace(/[,.]+$/u,''),reader=fold(t.reader_importance);
 if(!condition||!reader.startsWith(condition))return false;
 const tail=reader.slice(condition.length);
 // The prerequisite must lead a genuine conditional consequence, rather than
 // being mentioned elsewhere on the card or followed by an already-open claim.
 return /^[,\s]+/u.test(tail)&&/\b(?:will|would|could|may)\b|(?:^|\s)θα\s/u.test(tail)&&!promisedUnconditionally(reader);
}
export function readerEligibilityIssues(topic,sources){
 const t=topic||{},allowed=sourceIndex(Array.isArray(sources)?sources:[]),records=[];
 let incomplete=false;
 for(const url of Array.isArray(t.source_urls)?t.source_urls:[]){
  const s=allowed.get(sourceURLKey(url));
  if(s?.reader_evidence_incomplete===true)incomplete=true;
  for(const e of (Array.isArray(s?.reader_evidence)?s.reader_evidence:[]).slice(0,4)){
   if(typeof e?.call_id==='string'&&e.call_id&&typeof e.text==='string'&&e.text.trim())records.push(fold(e.text.slice(0,2400)));
  }
 }
 const issues=[];
 if(!['current','conditional'].includes(t.impact_status))issues.push(issue('impact_status',t.impact_status==='monitor'?'MONITOR_ONLY':'INVALID_VALUE'));
 if(t.impact_status==='current'&&t.impact_condition!==null)issues.push(issue('impact_status','CONDITIONAL_IMPACT_CANNOT_BE_CURRENT'));
 if(incomplete)issues.push(issue('source_urls','READER_EFFECT_EVIDENCE_INCOMPLETE'));
 if(!records.length)issues.push(issue('source_urls','READER_EFFECT_EVIDENCE_UNAVAILABLE'));
 else if(records.some(s=>noDecision.test(s)))issues.push(issue('source_urls','NO_DOCUMENTED_PRACTICAL_CHANGE'));
 else if(t.impact_status==='current'){
  if(records.some(s=>pending.test(s)))issues.push(issue('impact_status','SOURCE_EFFECT_STILL_CONDITIONAL'));
  if(!records.some(s=>sentences(s).some(c=>operative.test(c)&&!tentative.test(c)&&!negated.test(c))))issues.push(issue('source_urls','OPERATIVE_READER_EFFECT_NOT_ESTABLISHED'));
 }else if(t.impact_status==='conditional'&&!records.some(s=>pending.test(s)||/\bif approved\b|αν εγκριθει/u.test(s)))issues.push(issue('source_urls','CONDITIONAL_EFFECT_NOT_ESTABLISHED'));
 if(t.impact_status==='conditional'){
  if(!governedConsequence(t))issues.push(issue('reader_importance','CONDITION_DOES_NOT_GOVERN_PROMISE'));
  for(const field of ['title','alternative_title','reader_importance','proposed_opening','what_happened','why_now']){
   if(promisedUnconditionally(t[field]))issues.push(issue(field,'CONTRADICTS_REQUIRED_CONDITION'));
  }
 }
 return issues;
}
export function readerSelectable(t,sources){return readerEligibilityIssues(t,sources).length===0;}
