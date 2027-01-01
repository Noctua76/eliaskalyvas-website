import {sourceIndex,sourceURLKey} from './source-url.mjs';
import {quantitativeIssues,maskQuantities} from './claim-quantities.mjs';

export const READER_ELIGIBILITY_POLICY='nyra-reader-eligibility-0.6';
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
const sourceConditional=text=>pending.test(text)||/\b(?:if|provided|might|could|may|tentative|proposed)\b|(?:^|\s)(?:αν|εφοσον|ενδεχεται|υπο εγκριση)(?:\s|$)/u.test(text);
const operative=/\b(?:took effect|in force|now available|is available|are available|is collecting|collects|can challenge|enacted|entered into effect)\b|(?:τεθηκε σε ισχυ|τεθηκαν σε ισχυ|ισχυει (?:ηδη|απο)|εφαρμοζεται ηδη|ειναι (?:ηδη )?διαθεσιμ|πληρωνουν λιγοτερα|συλλεγει στοιχεια|δικαιουνται ηδη)/u;
const tentative=/\b(?:discuss|debate|consider|propos|might|could|if approved)\w*\b|(?:συζητ|εξεταζ|προτειν|προταθηκε|αν εγκριθει|θα μπορουσ)/u;
const negated=/\b(?:not|never|cannot|no longer|does not mean)\b|(?:δεν |μην |ουτε |χωρις )/u;
const bypass=/\b(?:regardless of|irrespective of|without (?:the )?approval|approval is not required)\b|(?:ανεξαρτητα απο|ασχετα απο|χωρις (?:να χρειαζεται |την )?εγκριση|δεν χρειαζεται εγκριση)/u;
const alreadyOccurred=/\b(?:opened|began|has started|have started|now accepts|now accepting|is now open)\b|(?:ανοιξαν|ανοιξε|εχουν ανοιξει|ξεκινησαν|ξεκινησε|αρχισαν|αρχισε|δεχεται ηδη)/u;
const futureCue=/\b(?:if|when|will|would|could|may|pending|after|before)\b|(?:^|\s)(?:αν|εφοσον|οταν|θα|πριν|μετα|εκκρεμει|προτου|υπο προϋποθεσεις)(?:\s|$)/u;
const availableNow=/\b(?:can already (?:apply|submit)|can (?:apply|submit) (?:right )?now|apply now|applications? (?:are |is )?(?:already )?open|(?:already|now) available)\b|(?:μπορ[^.!?;]{0,55}ηδη[^.!?;]{0,55}(?:αιτηση|αιτησεις|υποβαλ)|(?:ηδη|τωρα)[^.!?;]{0,40}(?:διαθεσιμ|ανοιχτες αιτησεις)|υποβαλ[^.!?;]{0,30}αιτηση[^.!?;]{0,25}(?:ηδη|τωρα))/u;
const splitStatements=text=>fold(text).split(/[!?;\n]+|(?<!\d)\.|\.(?!\d)/u).map(s=>s.trim()).filter(Boolean);
const sentences=splitStatements;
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
 return splitStatements(text).flatMap(s=>{
  s=s.trim();
  // A compound prerequisite belongs to one conditional assertion. Coordination
  // elsewhere separates assertions and cannot lend another measure its status.
  if(prefix&&s.startsWith(prefix)&&/^[,\s]+/u.test(s.slice(prefix.length))){const parts=split(s.slice(prefix.length));return [prefix+parts[0],...parts.slice(1)];}
  return split(s);
 }).map(s=>s.trim()).filter(Boolean);
}

// Field-level source alignment. Editorial wrappers can vary, but factual content
// must remain inside this claim's supported vocabulary. Equivalences preserve
// direction and audience: e.g. cheaper/lower, not cheaper/higher; school pupils
// are not university students. Unknown paraphrases fail closed, never trigger a
// second model call. No model-supplied "supported" flag can override this check.
const conceptGroups=[
 ['decrease','reduce reduced reduces reduction reducing decrease decreases decreased decreasing lower lowered lowering less cheaper smaller cut cuts μειωνεται μειωνονται μειωση μειωμενη μειωμενο μειωμενες μειωμενα μειωμενης μειωμενων μειωνει μειωνουν λιγοτερο λιγοτερα χαμηλοτερο χαμηλοτερα χαμηλοτερη φθηνοτερο φθηνοτερα φθηνοτερη'],
 ['increase','more increase increases increased increasing higher rise rises rising raise raises raised αυξανεται αυξανονται αυξηση αυξημενο αυξημενη αυξημενα αυξανει αυξανουν περισσοτερο περισσοτερα ακριβοτερο ακριβοτερη υψηλοτερο'],
 ['cost','cost costs charge charges charging fee fees expense expenses bill bills fare fares price prices κοστος χρεωση χρεωσεις χρεωσεων τιμη τιμες τιμης τιμων εισιτηριο εισιτηριου εισιτηρια λογαριασμος λογαριασμου λογαριασμοι'],
 ['eligible','eligible qualifying entitled beneficiaries δικαιουχος δικαιουχοι δικαιουχους δικαιουχων επιλεξιμος επιλεξιμοι επιλεξιμους επιλεξιμων'],
 ['patient','patient patients ασθενης ασθενεις ασθενων'],
 ['resident','resident residents inhabitant inhabitants κατοικος κατοικοι κατοικους κατοικων'],
 ['employee','employee employees worker workers staff εργαζομενος εργαζομενοι εργαζομενους εργαζομενων'],
 ['pupil','pupil pupils schoolchild schoolchildren μαθητης μαθητες μαθητων'],
 ['student','student students φοιτητης φοιτητες φοιτητων'],
 ['retiree','retiree retirees pensioner pensioners συνταξιουχος συνταξιουχοι συνταξιουχους συνταξιουχων'],
 ['unemployed','unemployed jobless ανεργος ανεργοι ανεργους ανεργων'],
 ['user','user users χρηστης χρηστες χρηστων'],
 ['passenger','passenger passengers commuter commuters επιβατης επιβατες επιβατων'],
 ['household','household households νοικοκυριο νοικοκυρια νοικοκυριων'],
 ['approve','approval approve approves approved ratify ratified ratification εγκριση εγκρισης εγκριθει εγκριθουν εγκριθηκε'],
 ['open','open opens opened opening ανοιξει ανοιξουν ανοιξαν ανοιγμα ανοιχτες'],
 ['training','training retraining καταρτιση καταρτισης επανακαταρτιση επανακαταρτισης εκπαιδευση εκπαιδευσης'],
 ['free','free δωρεαν'],
 ['access','access προσβαση προσβασης'],
 ['service','service services υπηρεσια υπηρεσιες υπηρεσιων'],
 ['flexible','flexible flexibility ευελικτο ευελικτα ευελιξια'],
 ['pay','pay pays paying πληρωνει πληρωνουν πληρωνεις κοστιζει κοστιζουν'],
 ['hours','hours timetable timetables ωραριο ωραριου ωρες'],
 ['collect','collect collects collected collecting collection συλλεγει συλλεγουν συλλεγεται συλλεγονται συλλεξει συλλογη'],
 ['device','device devices συσκευη συσκευης συσκευες συσκευων'],
 ['data','data στοιχεια στοιχειων'],
 ['check','check checks ελεγχος ελεγχο ελεγχου'],
 ['agreement','agreement συμφωνια συμφωνιας'],
 ['programme','programme program προγραμμα προγραμματος'],
 ['application','application applications apply submit αιτηση αιτησεις αιτησεων'],
 ['today','today σημερα'],
 ['now','now currently ηδη τωρα πλεον'],
 ['previous','previous prior προηγουμενος προηγουμενη προηγουμενο προηγουμενου'],
 ['month','month months monthly μηνα μηνες μηνιαια'],
 ['year','year years yearly annually ετος ετη ετησια'],
];
const concepts=new Map(conceptGroups.flatMap(([key,words])=>words.split(' ').map(word=>[word,key])));
const presentationWords=new Set(('the a an of for to in on by at and with as is are was were be been being it its this that these those your you their they them we our own from under into through does do did has have had can will would could may might if when after before only then once still yet already not no cannot never without subject provided pending requires require needed needs need first must until about what which who how why much mean means meaning know learn understand offer offers get gets pay pays gain benefit benefits affect affects changes change new reader readers question example synthetic what happens happened documented practical relevance attention important importance significant consequence consequences compared relative versus against each '+
 'ο η το οι τα την τον της του των τις τους ενας ενα μια με για σε απο στον στην στο στους στις στα και η ως που πως τι ποιος ποια ποιο ποιοι ποιες ποιαν ποτε γιατι ποσο σου σας μας τους αυτος αυτη αυτο αυτα αυτες των ειναι ηταν εχει εχουν θα αν εφοσον οταν μετα πριν μονο τοτε πρωτα ακομη ηδη μεχρι μπορει μπορουν μπορεις μπορουσε μπορουσαν ενδεχεται χρειαζεται χρειαζονται χρειαστει πρεπει υπο προϋποθεσεις προϋποθεση προτου δεν μην χωρις ουτε οχι σημαινει αλλαζει αλλαζουν γνωριζεις μαθεις δεις δινει δωσουν λαβουν υποβαλουν συμμετασχεις συμμετασχουν διεκδικησουν διεκδικησεις παραδειγμα συνθετικο νεα νεο νεες νεων εκκρεμει εκκρεμουν help helps about γινεται γινονται case περιπτωση λαμβανουν μεσω να μαθει μπορεσεις απαιτει απαιτουν ισχυει ισχυ υλοποιηση αρχιζει').split(' ').map(word=>concepts.get(word)||stem(word)));
const conceptTerms=text=>clean(maskQuantities(text)).split(' ').filter(Boolean).map(word=>concepts.get(word)||stem(word));
const factualTerms=text=>conceptTerms(text).filter(word=>!presentationWords.has(word));
const conceptFacet=(text,facet)=>{
 const words=new Set(conceptTerms(text)),required=conceptTerms(facet).filter(w=>!presentationWords.has(w));
 return required.length>0&&required.every(w=>words.has(w));
};
const fieldSentences=splitStatements;
const denial=/\b(?:not yet|cannot yet|does not mean|can(?:not|'t) already)\b|(?:δεν[^,.!?;]{0,40}(?:ακομη|ηδη)|δεν σημαινει)/u;
const negative=/\b(?:not|no|never|cannot)\b|(?:^|\s)(?:δεν|οχι|ουτε|μην|χωρις)(?:\s|$)/u;
const uncertain=/\b(?:could|might|may|would)\b|(?:ενδεχεται|θα μπορουσ|υπο προϋποθεσεις)/u;
const certainty=/\b(?:definitely|certainly|guaranteed|unconditionally|irrespective|regardless)\b|(?:σιγουρα|βεβαια|βεβαιο|εγγυημεν|ανεξαρτητα|οπωσδηποτε)/u;
const currentPromise=/\b(?:(?:is|are) (?:now |already )?available|can (?:already )?(?:apply|submit|get|receive)|apply now|is (?:now )?open)\b|(?:ειναι[^,.!?;]{0,20}διαθεσιμ|μπορ[^,.!?;]{0,25}(?:υποβαλ|καν[^ ]* αιτηση)|δεχεται ηδη)/u;
function conditionGoverns(sentence,condition){
 const s=fold(sentence),prerequisite=conceptTerms(condition).filter(w=>!presentationWords.has(w));
 if(!prerequisite.length||!prerequisite.every(w=>conceptTerms(s).includes(w)))return false;
 // A conditional lead governs its consequent. A suffix must explicitly be a
 // necessary condition; merely mentioning approval or "before approval" fails.
 return /^(?:if |provided |αν |εφοσον )/u.test(s)||/\b(?:only if|subject to|provided that)\b|(?:μονο αν|μονο μετα|υπο την προϋποθεση|εφοσον )/u.test(s);
}
// A place mentioned for editorial interest is not a claim of legal application.
// Territorial application, including in the visible rationale, needs an actual
// source assertion about this same change/audience/timing in that jurisdiction.
const jurisdictions=[['GR','(?:greece|ελλαδ(?:α|ας))'],['UK','(?:united kingdom|uk|britain|ηνωμενο βασιλειο|βρετανια)']];
const territorialVerb=/\b(?:applies?|applied|in force|effective|enforced|is available|are available)\b|(?:ισχυει|ισχυουν|εφαρμοζεται|εφαρμοζονται|τεθηκε σε ισχυ|εχει εφαρμογη)/gu;
function territorialClaims(value){
 const claims=new Set();
 for(const sentence of fieldSentences(value))for(const verb of sentence.matchAll(territorialVerb)){
  const before=sentence.slice(0,verb.index);
  if(/(?:\b(?:not|never|cannot)|(?:^|\s)(?:δεν|μην|ουτε))\s*(?:(?:yet|already|necessarily|automatically|ηδη|ακομη|αυτοματως)\s*)?$/u.test(before))continue;
  const tail=sentence.slice(verb.index+verb[0].length);
  for(const [key,place]of jurisdictions){
   // The location must govern this predicate, not just occur later in a
   // sentence about the UK which happens to mention Greek reader interest.
   const suffix=new RegExp('^(?:\\s+(?:already|now|currently|today|also|equally|ηδη|σημερα|και)){0,4}\\s+(?:in|across|throughout|στην|στη|στο|σε)\\s+(?:the\\s+)?'+place+'(?![\\p{L}])','u');
   const prefix=new RegExp('^\\s*(?:(?:in|across|throughout|στην|στη|στο|σε)\\s+(?:the\\s+)?'+place+'(?![\\p{L}])|'+place+'\\s*:)','u');
   if(suffix.test(tail)||prefix.test(before))claims.add(key);
  }
 }
 return claims;
}
function jurisdictionIssues(text,units,t){
 return [...territorialClaims(text)].filter(key=>!units.some(u=>territorialClaims(u).has(key)&&['subject','change','audience','when'].every(k=>containsFacet(u,t.reader_claim[k]))&&!negated.test(u)&&!noDecision.test(u)&&(t.impact_status!=='current'||!sourceConditional(u)))).map(()=> 'CARD_JURISDICTION_NOT_BOUND_TO_SOURCE');
}
// Bind an ISO date to its clause's event, not merely a date appearing somewhere
// in the witness. Unknown roles in a multi-date claim fail closed.
function datedEvents(value){
 const text=fold(value),entries=[];
 const clauses=text.split(/,(?!\d)|[;!?\n]|(?<!\d)\.|\.(?!\d)|\s+(?:and|but|whereas|και|αλλα|ενω)\s+/u);
 for(const clause of clauses){
  const ds=clause.match(/\b\d{4}-\d{2}-\d{2}\b/gu)||[];
  const applications=/\b(?:applications?|apply)\b|αιτησ/u.test(clause),opening=/\b(?:open\w*|apply|submit|available)\b|(?:ανοι|υποβα|διαθεσιμ)/u.test(clause),closing=/\b(?:clos\w*|deadline)\b|(?:προθεσμ|κλειν|ληγουν)/u.test(clause);
  const benefit=/\b(?:benefit|subsidy|payment|service|programme|program)\b|(?:παροχ|επιδοτησ|καταβολ|υπηρεσι|προγραμμα)/u.test(clause),start=/\b(?:start\w*|begin\w*|available|have|has|get|receive|in force|takes? effect)\b|(?:εναρξ|ξεκιν|διαθεσιμ|ισχυ|λαβουν|παρεχ)/u.test(clause);
  const event=applications&&(opening||closing)?closing?'applications_close':'applications_open':benefit&&start?'effect_start':null;
  for(const date of ds)entries.push({date,event:ds.length>1?null:event});
 }
 return entries;
}
function dateEventIssues(text,witness){
 const source=datedEvents(witness),multi=new Set(source.map(r=>r.date)).size>1;
 return datedEvents(text).filter(r=>!source.some(s=>s.date===r.date&&(r.event&&s.event?r.event===s.event:!multi))).map(()=> 'CARD_DATE_EVENT_NOT_BOUND_TO_SOURCE');
}
function cardFieldIssues(t,witness){
 const c=t.reader_claim,issues=[];
 const supported=new Set(factualTerms([c.subject,c.change,c.audience,c.when,t.impact_condition||'',witness].join(' ')));
 const groups=new Set(['patient','resident','employee','pupil','student','retiree','unemployed','user','passenger','household']);
 const affected=new Set(conceptTerms(c.audience)),effect=new Set(conceptTerms(c.change));
 // Reuse only the bound assertion, never another measure's vocabulary.
 // Audience-role and directional checks below additionally prevent words from
 // that assertion being reassigned to an incompatible reader consequence.
 const checkFields=['title','alternative_title','proposed_opening','what_happened','why_now'];
 for(const field of checkFields){
  if(field==='alternative_title'&&t[field]===null)continue;
  const text=fold(t[field]);
  if(!text){issues.push(issue(field,'CARD_FIELD_REQUIRED'));continue;}
  if(factualTerms(text).some(word=>!supported.has(word)))issues.push(issue(field,'CARD_ASSERTION_NOT_SUPPORTED'));
  if(field!=='why_now'&&!conceptFacet(text,c.subject))issues.push(issue(field,'CARD_SUBJECT_NOT_BOUND_TO_CLAIM'));
  const fieldTerms=conceptTerms(text);
  if(fieldTerms.some(word=>groups.has(word))&&!conceptFacet(text,c.audience))issues.push(issue(field,'CARD_AUDIENCE_NOT_BOUND_TO_SOURCE'));
  if(fieldTerms.some(word=>groups.has(word)&&!affected.has(word)))issues.push(issue(field,'CARD_AUDIENCE_NOT_BOUND_TO_SOURCE'));
  if(effect.has('decrease')&&fieldTerms.includes('increase')||effect.has('increase')&&fieldTerms.includes('decrease'))issues.push(issue(field,'CARD_EFFECT_CONTRADICTS_SOURCE'));
  issues.push(...quantitativeIssues(text,witness,c).map(code=>issue(field,code)));
  for(const sentence of fieldSentences(text)){
   const pendingDenial=t.impact_status!=='current'&&denial.test(sentence)&&!certainty.test(sentence);
   if(t.impact_status==='conditional'&&/\d{4}-\d{2}-\d{2}/u.test(sentence)&&!conditionGoverns(sentence,t.impact_condition))issues.push(issue(field,'CARD_DATE_CONDITION_NOT_GOVERNING'));
   if(negative.test(sentence)&&!pendingDenial)issues.push(issue(field,'CARD_POLARITY_CONTRADICTS_SOURCE'));
   if(t.impact_status==='conditional'&&!pendingDenial&&!(field==='why_now'&&factualTerms(sentence).length===0)){
    const governed=conditionGoverns(sentence,t.impact_condition);
    if(certainty.test(sentence)||!governed&&!uncertain.test(sentence)&&!pending.test(sentence))issues.push(issue(field,'CARD_CONDITION_NOT_GOVERNING'));
    if(currentPromise.test(sentence)&&!governed)issues.push(issue(field,'CARD_PRESENT_ACCESS_NOT_SUPPORTED'));
   }
   if(t.impact_status==='scheduled'&&!pendingDenial&&currentPromise.test(sentence))issues.push(issue(field,'CARD_PRESENT_ACCESS_NOT_SUPPORTED'));
  }
 }
 return issues;
}

export function readerEligibilityIssues(topic,sources,{now=Date.now()}={}){
 const t=topic||{},allowed=sourceIndex(Array.isArray(sources)?sources:[]),issues=[];
 // A recorded negative editorial fit cannot be resurrected by a saved card or
 // a direct selection request. Positive fit remains an editorial judgment,
 // never proof of facts or a substitute for the source checks below.
 if(t.editorial_checks?.signals_fit===false)issues.push(issue('editorial_checks.signals_fit','EDITORIAL_SCOPE_NOT_MET'));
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
 const evidenceKey=s=>fold(s).replace(/[^\p{L}\p{N}%€$£.,:/+\-]+/gu,' ').replace(/\.+$/u,'').trim();
 const witness=units.find(u=>evidenceKey(u)===evidenceKey(c.quote));
 if(!witness)return [...issues,issue('reader_claim.quote','CLAIM_NOT_IN_SINGLE_EVIDENCE_UNIT')];
 for(const field of ['subject','change','audience','when'])if(!containsFacet(witness,c[field]))issues.push(issue('reader_claim.'+field,'FACET_NOT_IN_CLAIM_EVIDENCE'));
 if(issues.length)return issues;
 if(t.impact_status==='scheduled'&&sourceConditional(witness))issues.push(issue('impact_status','SCHEDULED_DATE_STILL_CONDITIONAL'));
 for(const field of ['change','audience'])issues.push(...quantitativeIssues(c[field],witness,c).map(code=>issue('reader_claim.'+field,code)));
 issues.push(...quantitativeIssues(t.reader_importance,witness,c).map(code=>issue('reader_importance',code)));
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
 if(linkedUnits.some(u=>clean(u)!==clean(witness)&&containsFacet(u,c.subject)&&containsFacet(u,c.change)&&(noDecision.test(u)||negated.test(u)||t.impact_status==='current'&&pending.test(u)||t.impact_status==='scheduled'&&sourceConditional(u)||t.impact_status!=='current'&&operative.test(u)&&!futureCue.test(u)&&!pending.test(u))))issues.push(issue('reader_claim.quote','CONFLICTING_CLAIM_EVIDENCE'));
 for(const field of ['title','proposed_opening','what_happened','why_now','reader_importance']){
  if(field!=='why_now'&&!conceptFacet(t[field],c.subject))issues.push(issue(field,'CARD_SUBJECT_NOT_BOUND_TO_CLAIM'));
  if(['scheduled','conditional'].includes(t.impact_status)&&!futureCue.test(fold(t[field]))&&!pending.test(fold(t[field]))&&!(field==='why_now'&&factualTerms(t[field]).length===0))issues.push(issue(field,'CARD_TIMING_NOT_CONDITIONAL'));
 }
 if(!/\b(?:all|everyone|everybody)\b|(?:^|\s)(?:ολοι|ολες|ολα|οποιοσδηποτε)(?:\s|$)/u.test(fold(c.audience)))for(const field of ['title','proposed_opening','what_happened','why_now','reader_importance'])if(/\b(?:all|everyone|everybody)\b|(?:^|\s)(?:ολοι|ολες|ολα|οποιοσδηποτε)(?:\s|$)/u.test(fold(t[field])))issues.push(issue(field,'CARD_AUDIENCE_BROADENED'));
 const supportedDates=new Set((c.when+' '+c.quote).match(/\d{4}-\d{2}-\d{2}/g)||[]);
 for(const field of ['title','proposed_opening','what_happened','why_now','reader_importance'])if((String(t[field]||'').match(/\d{4}-\d{2}-\d{2}/g)||[]).some(d=>!supportedDates.has(d)))issues.push(issue(field,'CARD_TIME_NOT_BOUND_TO_CLAIM'));
 for(const field of ['change','audience','when'])if(!containsFacet(t.reader_importance,c[field]))issues.push(issue('reader_importance','READER_'+field.toUpperCase()+'_NOT_BOUND_TO_CLAIM'));
 if(t.impact_status==='conditional'){
  if(!containsFacet(witness,t.impact_condition))issues.push(issue('impact_condition','CONDITION_NOT_IN_CLAIM_EVIDENCE'));
  if(!governedConsequence(t))issues.push(issue('reader_importance','CONDITION_DOES_NOT_GOVERN_PROMISE'));
 }
 if(['scheduled','conditional'].includes(t.impact_status))for(const field of ['title','alternative_title','reader_importance','proposed_opening','what_happened','why_now'])if(promisedUnconditionally(t[field]))issues.push(issue(field,'CONTRADICTS_REQUIRED_CONDITION'));

 // Include the newly visible rationale in these factual relationship checks.
 for(const field of ['title','alternative_title','proposed_opening','what_happened','why_now','reader_importance','why_significant']){
  issues.push(...jurisdictionIssues(t[field],linkedUnits,t).map(code=>issue(field,code)));
  issues.push(...dateEventIssues(t[field],witness).map(code=>issue(field,code)));
  if(field==='why_significant')issues.push(...quantitativeIssues(t[field],witness,c).map(code=>issue(field,code)));
 }

 issues.push(...cardFieldIssues(t,witness));

 return issues;
}
export function readerSelectable(t,sources,options){return readerEligibilityIssues(t,sources,options).length===0;}
