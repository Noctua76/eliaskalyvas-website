import {sourceIndex,sourceURLKey} from './source-url.mjs';

export const READER_ELIGIBILITY_POLICY='nyra-reader-eligibility-0.2';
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
const alreadyOccurred=/\b(?:opened|began|has started|have started|now accepts|now accepting|is now open)\b|(?:ανοιξαν|ανοιξε|εχουν ανοιξει|ξεκινησαν|ξεκινησε|αρχισαν|αρχισε|δεχεται ηδη)/u;
const futureCue=/\b(?:if|when|will|would|could|may|pending|after|before)\b|(?:^|\s)(?:αν|εφοσον|οταν|θα|πριν|μετα|εκκρεμει|προτου|υπο προϋποθεσεις)(?:\s|$)/u;
const availableNow=/\b(?:can already (?:apply|submit)|can (?:apply|submit) (?:right )?now|apply now|applications? (?:are |is )?(?:already )?open|(?:already|now) available)\b|(?:μπορ[^.!?;]{0,55}ηδη[^.!?;]{0,55}(?:αιτηση|αιτησεις|υποβαλ)|(?:ηδη|τωρα)[^.!?;]{0,40}(?:διαθεσιμ|ανοιχτες αιτησεις)|υποβαλ[^.!?;]{0,30}αιτηση[^.!?;]{0,25}(?:ηδη|τωρα))/u;
const sentences=text=>fold(text).split(/[.!?;\n]+/u).map(s=>s.trim()).filter(Boolean);
function promisedUnconditionally(text){
 return sentences(text).some(s=>{
  if(bypass.test(s))return true;
  // "If applications open, ..." describes a prerequisite, not present access.
  // Inspect its consequent; an "already apply" claim there is still rejected.
  const comma=s.indexOf(','),claim=/^(?:if |αν |εφοσον |οταν )/u.test(s)&&comma>=0?s.slice(comma+1):s;
  const match=claim.search(availableNow),past=claim.search(alreadyOccurred);
  const bareFutureQuestion=match>=0&&/^applications? open$/u.test(claim.match(availableNow)[0])&&futureCue.test(claim.slice(0,match));
  return match>=0&&!bareFutureQuestion&&!negated.test(claim.slice(0,match))||past>=0&&!negated.test(claim.slice(0,past))&&!futureCue.test(claim.slice(0,past));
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
// Claim facets must share one complete source assertion. A status elsewhere in
// the page, or a status about a different measure, can never qualify this claim.
const claimFields=['subject','change','audience','when','source_url','quote'];
const clean=s=>fold(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const stop=new Set('the a an of for to in on by at and with as is are το τα τη την τον τις τους οι ο η ενα μια με για σε απο των του και'.split(' '));
const terms=s=>clean(s).split(' ').filter(x=>x&&!stop.has(x));
const stem=s=>/[α-ω]/u.test(s)&&s.length>6?s.slice(0,-2):s.replace(/s$/u,'');
function containsFacet(text,facet){
 const hay=terms(text).map(stem),needle=terms(facet).map(stem);
 return needle.length>0&&hay.some((_,i)=>needle.every((v,n)=>hay[i+n]===v));
}
function evidenceUnits(text,condition){
 const prefix=fold(condition).replace(/[,.]+$/u,'');
 const split=s=>s.split(/\s+(?:and|και|while|whereas|but|ενω|αλλα|ωστοσο)\s+/u);
 return fold(text).split(/[.!?;\n]+/u).flatMap(s=>{
  s=s.trim();
  // A compound prerequisite belongs to one conditional assertion. Coordination
  // elsewhere separates assertions and cannot lend another measure its status.
  if(prefix&&s.startsWith(prefix)&&/^[,\s]+/u.test(s.slice(prefix.length))){const parts=split(s.slice(prefix.length));return [prefix+parts[0],...parts.slice(1)];}
  return split(s);
 }).map(s=>s.trim()).filter(Boolean);
}

export function readerEligibilityIssues(topic,sources,{now=Date.now()}={}){
 const t=topic||{},allowed=sourceIndex(Array.isArray(sources)?sources:[]),issues=[];
 const c=t.reader_claim;
 if(!['current','scheduled','conditional'].includes(t.impact_status))issues.push(issue('impact_status',t.impact_status==='monitor'?'MONITOR_ONLY':'INVALID_VALUE'));
 if(['current','scheduled'].includes(t.impact_status)&&t.impact_condition!==null)issues.push(issue('impact_status','CONDITIONAL_IMPACT_CANNOT_BE_CURRENT'));
 if(!c||typeof c!=='object'||Array.isArray(c))return [...issues,issue('reader_claim','CLAIM_BINDING_REQUIRED')];
 for(const field of claimFields)if(typeof c[field]!=='string'||!c[field].trim()||c[field].length>(field==='quote'?1200:field==='source_url'?2500:300))issues.push(issue('reader_claim.'+field,'INVALID_CLAIM_FACET'));
 if(Object.keys(c).some(k=>!claimFields.includes(k)))issues.push(issue('reader_claim','UNEXPECTED_FIELD'));
 if(issues.length)return issues;
 const key=sourceURLKey(c.source_url),source=allowed.get(key);
 if(!key||!source||!Array.isArray(t.source_urls)||!t.source_urls.some(u=>sourceURLKey(u)===key))return [issue('reader_claim.source_url','UNBOUND_CLAIM_SOURCE')];
 if(source.reader_evidence_incomplete===true)issues.push(issue('source_urls','READER_EFFECT_EVIDENCE_INCOMPLETE'));
 const records=(Array.isArray(source.reader_evidence)?source.reader_evidence:[]).filter(e=>typeof e?.call_id==='string'&&e.call_id&&typeof e.text==='string'&&e.text.trim());
 if(!records.length)return [...issues,issue('source_urls','READER_EFFECT_EVIDENCE_UNAVAILABLE')];
 const units=records.flatMap(r=>evidenceUnits(r.text,t.impact_condition));
 const linkedUnits=(t.source_urls||[]).flatMap(url=>{
  const evidence=allowed.get(sourceURLKey(url))?.reader_evidence;
  return (Array.isArray(evidence)?evidence:[]).filter(e=>typeof e?.call_id==='string'&&e.call_id&&typeof e.text==='string').flatMap(e=>evidenceUnits(e.text,t.impact_condition));
 });
 const witness=units.find(u=>clean(u)===clean(c.quote));
 if(!witness)return [...issues,issue('reader_claim.quote','CLAIM_NOT_IN_SINGLE_EVIDENCE_UNIT')];
 for(const field of ['subject','change','audience','when'])if(!containsFacet(witness,c[field]))issues.push(issue('reader_claim.'+field,'FACET_NOT_IN_CLAIM_EVIDENCE'));
 if(issues.length)return issues;
 if(noDecision.test(witness))issues.push(issue('reader_claim.quote','NO_DOCUMENTED_PRACTICAL_CHANGE'));
 else if(t.impact_status==='current'){
  if(pending.test(witness)||futureCue.test(witness))issues.push(issue('impact_status','SOURCE_EFFECT_STILL_CONDITIONAL'));
  if(!operative.test(witness)||tentative.test(witness)||negated.test(witness))issues.push(issue('reader_claim.quote','OPERATIVE_READER_EFFECT_NOT_ESTABLISHED'));
  const dates=(c.when+' '+witness).match(/\d{4}-\d{2}-\d{2}/g)||[];
  if(dates.some(d=>Date.parse(d+'T00:00:00Z')>now))issues.push(issue('reader_claim.when','EFFECTIVE_DATE_IN_FUTURE'));
 }else if(t.impact_status==='scheduled'&&!((c.when.match(/\d{4}-\d{2}-\d{2}/g)||[]).some(d=>Date.parse(d+'T00:00:00Z')>now)))issues.push(issue('reader_claim.when','SCHEDULED_EFFECT_NEEDS_FUTURE_DATE'));
 else if(!futureCue.test(witness)&&!pending.test(witness))issues.push(issue('reader_claim.quote','CONDITIONAL_EFFECT_NOT_ESTABLISHED'));
 // A conflicting assertion about this SAME change cannot be ignored. Assertions
 // about another measure are irrelevant; they neither qualify nor disqualify it.
 if(linkedUnits.some(u=>clean(u)!==clean(witness)&&containsFacet(u,c.subject)&&containsFacet(u,c.change)&&(noDecision.test(u)||negated.test(u)||t.impact_status==='current'&&pending.test(u)||t.impact_status!=='current'&&operative.test(u)&&!futureCue.test(u)&&!pending.test(u))))issues.push(issue('reader_claim.quote','CONFLICTING_CLAIM_EVIDENCE'));
 for(const field of ['title','proposed_opening','what_happened','reader_importance']){
  if(!containsFacet(t[field],c.subject))issues.push(issue(field,'CARD_SUBJECT_NOT_BOUND_TO_CLAIM'));
  if(['scheduled','conditional'].includes(t.impact_status)&&!futureCue.test(fold(t[field]))&&!pending.test(fold(t[field])))issues.push(issue(field,'CARD_TIMING_NOT_CONDITIONAL'));
 }
 if(!/\b(?:all|everyone|everybody)\b|(?:^|\s)(?:ολοι|ολες|ολα|οποιοσδηποτε)(?:\s|$)/u.test(fold(c.audience)))for(const field of ['title','proposed_opening','what_happened','reader_importance'])if(/\b(?:all|everyone|everybody)\b|(?:^|\s)(?:ολοι|ολες|ολα|οποιοσδηποτε)(?:\s|$)/u.test(fold(t[field])))issues.push(issue(field,'CARD_AUDIENCE_BROADENED'));
 const supportedDates=new Set((c.when+' '+c.quote).match(/\d{4}-\d{2}-\d{2}/g)||[]);
 for(const field of ['title','proposed_opening','what_happened','reader_importance'])if((String(t[field]||'').match(/\d{4}-\d{2}-\d{2}/g)||[]).some(d=>!supportedDates.has(d)))issues.push(issue(field,'CARD_TIME_NOT_BOUND_TO_CLAIM'));
 for(const field of ['change','audience','when'])if(!containsFacet(t.reader_importance,c[field]))issues.push(issue('reader_importance','READER_'+field.toUpperCase()+'_NOT_BOUND_TO_CLAIM'));
 if(t.impact_status==='conditional'){
  if(!containsFacet(witness,t.impact_condition))issues.push(issue('impact_condition','CONDITION_NOT_IN_CLAIM_EVIDENCE'));
  if(!governedConsequence(t))issues.push(issue('reader_importance','CONDITION_DOES_NOT_GOVERN_PROMISE'));
 }
 if(['scheduled','conditional'].includes(t.impact_status))for(const field of ['title','alternative_title','reader_importance','proposed_opening','what_happened','why_now'])if(promisedUnconditionally(t[field]))issues.push(issue(field,'CONTRADICTS_REQUIRED_CONDITION'));

 return issues;
}
export function readerSelectable(t,sources,options){return readerEligibilityIssues(t,sources,options).length===0;}
