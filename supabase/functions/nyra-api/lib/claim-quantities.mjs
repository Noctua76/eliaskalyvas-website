// Claim-local numeric relations. No arithmetic, guessed conversions, external
// lookup or model verdict: value, unit, metric, delta/level, denominator and
// comparison basis must match an actual source relation together.
const fold=s=>(typeof s==='string'?s:'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const unitPattern='percentage\\s+points?|percent(?:age)?|τοις\\s+εκατο|ποσοστιαιες\\s+μοναδες|ευρω|euros?|eur|dollars?|usd|pounds?|gbp|milliseconds?|seconds?|minutes?|hours?|kilograms?|grams?|kilomet(?:re|er)s?|met(?:re|er)s?|lit(?:re|er)s?|kwh|mwh|mb|gb|kg|km|ms|[%€$£]|g|m|s|l';
const numberPattern=new RegExp('(?<![\\p{L}\\p{N}.,])([€$£])?\\s*([+-]?\\d+(?:[.,]\\d+)*)(?:\\s*('+unitPattern+'))?(?![\\p{L}\\p{N}])','gu');
const dates=text=>[...text.matchAll(/\b\d{4}-\d{2}-\d{2}\b/gu)].map(m=>[m.index,m.index+m[0].length]);
const canonicalUnit=u=>{
 if(['mb','gb','kwh','mwh'].includes(u))return u;
 if(/^(?:%|percent|percentage|τοις)/u.test(u))return /points/u.test(u)?'percentage-point':'percent';
 if(/^ποσοστιαι/u.test(u))return 'percentage-point';
 if(/^(?:€|eur|ευρω)/u.test(u))return 'EUR';if(/^(?:\$|usd|dollar)/u.test(u))return 'USD';if(/^(?:£|gbp|pound)/u.test(u))return 'GBP';
 for(const [key,re]of [['ms',/^(?:ms|millisecond)/u],['s',/^(?:s|second)/u],['min',/^minute/u],['h',/^hour/u],['kg',/^(?:kg|kilogram)/u],['g',/^(?:g|gram)/u],['km',/^(?:km|kilomet)/u],['m',/^(?:m|metre|meter)/u],['L',/^(?:l|litre|liter)/u]])if(re.test(u))return key;
 return u;
};
function literals(value){
 const text=fold(value),excluded=dates(text),out=[];
 for(const m of text.matchAll(numberPattern)){
  if(excluded.some(([a,b])=>m.index<b&&m.index+m[0].length>a))continue;
  const raw=m[2],unit=m[3]?canonicalUnit(m[3]):m[1]?canonicalUnit(m[1]):null;
  if(!unit)continue; // Entity/version numbers are handled by ordinary claim binding.
  const bad=(/^pound/u.test(m[3]||'')&&!m[1])||(raw.match(/[.,]/g)||[]).length>1||/^[+-]?\d{1,3},\d{3}$/u.test(raw)||m[1]&&m[3]&&canonicalUnit(m[1])!==unit;
  const [whole,fraction='']=raw.replace(',','.').replace(/^\+/,'').split('.');
  const integer=whole.replace(/^(-?)0+(?=\d)/u,'$1'),decimal=fraction.replace(/0+$/u,'');
  out.push({start:m.index,end:m.index+m[0].length,value:integer+(decimal?'.'+decimal:''),unit,bad:!!bad});
 }
 return {text,out};
}
export function maskQuantities(value){
 const {text,out}=literals(value);let cursor=0,result='';
 for(const q of out){result+=text.slice(cursor,q.start)+' quantity ';cursor=q.end;}return result+text.slice(cursor);
}
const metricGroups=[
 ['bill','bill bills λογαριασμος λογαριασμου λογαριασμοι λογαριασμων'],
 ['surcharge','surcharge surcharges επιβαρυνση επιβαρυνσεις'],
 ['fee','fee fees charge charges χρεωση χρεωσεις χρεωσεων τελος τελη'],
 ['price','price prices fare fares ticket tickets τιμη τιμες τιμης εισιτηριο εισιτηριου εισιτηρια'],
 ['rebate','rebate rebates refund refunds επιστροφη επιστροφες'],
 ['discount','discount discounts εκπτωση εκπτωσης εκπτωσεις εκπτωσεων'],
 ['subsidy','subsidy subsidies επιδοτηση επιδοτησεις επιδοτησης'],
 ['salary','salary salaries wage wages μισθος μισθου μισθοι'],
 ['pension','pension pensions συνταξη συνταξης συνταξεις'],
 ['tax','tax taxes vat φορος φοροι φορου φπα'],
 ['income','income incomes εισοδημα εισοδηματος'],
 ['storage','storage capacity αποθηκευση χωρητικοτητα'],
 ['dose','dose doses dosage δοση δοσεις δοσης'],
 ['rate','rate rates επιτοκιο επιτοκιου επιτοκια'],
 ['cost','cost costs expense expenses κοστος δαπανη δαπανες'],
];
const metricMap=new Map(metricGroups.flatMap(([key,words])=>words.split(' ').map(w=>[w,key])));
const words=text=>[...text.matchAll(/[\p{L}]+/gu)].map(m=>({word:m[0],start:m.index,end:m.index+m[0].length}));
const metricGrammar=new Set('a an the its their your is are was were now today with and separate additional new current previous prior from to by on of per at for lower reduced reduction reducing decreases decrease increased increase higher less more eligible for available provides has have becomes includes rate το ο η της του των την τον τα οι στο στον στην στους στις στα σε με απο κατα εως και νεα νεο προσθετη ξεχωριστη μειωση μειωμενος μειωμενοι μειωμενη χαμηλοτερος'.split(' '));
const metrics=text=>{
 const list=words(fold(text));return list.flatMap((w,i)=>{if(!metricMap.has(w.word))return [];
 const before=list[i-1],qualifier=before&&!metricGrammar.has(before.word)&&!metricMap.has(before.word)&&!/^(?:reduc|decreas|increas|lower|rais|μειω|μειων|αυξη|αυξαν)/u.test(before.word)?before.word:'';
 return [{...w,base:metricMap.get(w.word),key:(qualifier?qualifier+' ':'')+metricMap.get(w.word)}];});
};
const down=/\b(?:reduc\w*|decreas\w*|lower\w*|less|cheaper|cut\w*)\b|(?:μειω|μειων|λιγοτερ|φθηνοτερ|χαμηλοτερ)/u;
const up=/\b(?:increas\w*|higher|more|rais\w*|rise\w*)\b|(?:αυξη|αυξαν|περισσοτερ|υψηλοτερ)/u;
const basisWords=s=>maskQuantities(s).replace(/\b(?:prior|previous)\b|προηγουμεν\p{L}*/gu,'previous').replace(/\b(?:gross|net)\b/gu,m=>m).replace(/[€$£%]/gu,' ').replace(/[^\p{L}\p{N}]+/gu,' ').split(' ').filter(w=>w&&!new Set(['the','a','an','of','to','with','το','τον','τη','την','της','του','σε','με']).has(w)).map(w=>metricMap.get(w)||w.replace(/s$/u,'')).join(' ');
function rateBasis(scope){
 const frequency=scope.match(/\b(monthly|yearly|annually|weekly|daily)\b/u);
 if(frequency)return {monthly:'month',yearly:'year',annually:'year',weekly:'week',daily:'day'}[frequency[1]];
 const m=scope.match(/(?:\b(?:per|each)\s+|\/\s*|ανα\s+)([\p{L}-]+(?:\s+(?:hour|ωρα))?)/u);
 if(!m)return '';
 return m[1].replace(/μηνα|μηνες/u,'month').replace(/ετος|χρονο/u,'year').replace(/ημερα/u,'day').replace(/εβδομαδα/u,'week').replace(/s$/u,'');
}
// Recipient roles are part of the numeric relation, not a document-wide bag of
// audiences. An ambiguous local recipient cannot borrow the claim's audience.
const recipientGroups=[['household','household households νοικοκυριο νοικοκυρια νοικοκυριων'],['business','business businesses company companies firm firms επιχειρηση επιχειρησεις επιχειρησεων εταιρεια εταιρειες εταιρειων'],['patient','patient patients ασθενης ασθενεις ασθενων'],['resident','resident residents κατοικος κατοικοι κατοικους κατοικων'],['worker','worker workers employee employees staff εργαζομενος εργαζομενοι εργαζομενους εργαζομενων'],['pupil','pupil pupils μαθητης μαθητες μαθητων'],['student','student students φοιτητης φοιτητες φοιτητων'],['user','user users χρηστης χρηστες χρηστων'],['passenger','passenger passengers επιβατης επιβατες επιβατων'],['retiree','retiree retirees pensioner pensioners συνταξιουχος συνταξιουχοι συνταξιουχους'],['unemployed','unemployed jobless ανεργος ανεργοι ανεργους']];
const recipientMap=new Map(recipientGroups.flatMap(([key,names])=>names.split(' ').map(n=>[n,key])));
const recipients=text=>[...new Set(words(fold(text)).map(w=>recipientMap.get(w.word)).filter(Boolean))];
function relations(value,{change,subject,audience},isSource){
 const {text,out}=literals(value),main=[...new Set(metrics(change).map(m=>m.key))],subjectMetrics=new Set(metrics(subject).map(m=>m.key)),primary=main.length===1?main[0]:main.length===0&&subjectMetrics.size===1?[...subjectMetrics][0]:null;
 const allRecipients=recipients(text),claimRecipients=recipients(audience),fallbackRecipient=isSource?(allRecipients.length===1?allRecipients[0]:null):(claimRecipients.length===1?claimRecipients[0]:null);
 const boundaries=[0,...[...text.matchAll(/(?<!\d)[.;!?]|[.;!?](?!\d)|,(?!\d)(?!\s*(?:compared to|relative to|versus|against|σε σχεση με|εναντι))|\n|\s+(?:plus|with|including|and|but|whereas|και|με|συν|ενω)\s+/gu)].flatMap(m=>[m.index,m.index+m[0].length]),text.length].sort((a,b)=>a-b);
 return out.map((q,index)=>{
  const left=Math.max(...boundaries.filter(p=>p<=q.start)),right=Math.min(...boundaries.filter(p=>p>=q.end)),scope=text.slice(left,right),local=q.start-left;
  const candidates=metrics(scope).map(m=>({...m,distance:m.end<=local?local-m.end:m.start>=local+(q.end-q.start)?m.start-local-(q.end-q.start):0})).sort((a,b)=>a.distance-b.distance||a.start-b.start);
  let metric=candidates[0]?.key||(!isSource||out.length===1?primary:null);
  if(primary&&(candidates[0]?.base==='cost'||metric===candidates[0]?.base&&primary.endsWith(' '+candidates[0]?.base)))metric=primary;
  if(primary&&metric!==primary&&subjectMetrics.has(metric)&&(down.test(scope)||up.test(scope))&&!candidates.some(m=>m.key===primary))metric=primary;
  const before=text.slice(Math.max(left,index?out[index-1].end:left),q.start).split(/\s+/u).slice(-6).join(' '),after=text.slice(q.end,Math.min(right,out[index+1]?.start??right)).split(/\s+/u).slice(0,5).join(' ');
  const direction=down.test(before+' '+after)?'decrease':up.test(before+' '+after)?'increase':'level';
  const kind=/(?:\bby\b|κατα)\s*$/u.test(before)?'delta':/(?:\bfrom\b|απο)(?:[^\d]*)$/u.test(before)?'baseline':/(?:\bto\b|σε)\s*$/u.test(before)?'level':direction!=='level'?'delta':'level';
  const operator=/\b(?:up to|at most)\s*$|(?:εως|μεχρι)\s*$/u.test(before)?'maximum':/\b(?:at least)\s*$|τουλαχιστον\s*$/u.test(before)?'minimum':/\b(?:less than|below)\s*$|λιγοτερο απο\s*$/u.test(before)?'below':/\b(?:more than|above)\s*$|περισσοτερο απο\s*$/u.test(before)?'above':/\b(?:about|around|approximately)\s*$|περιπου\s*$/u.test(before)?'approximate':'exact';
  const tail=text.slice(q.end,right),basis=tail.match(/(?:\b(?:compared to|relative to|versus|against|from|on|of)\b|σε σχεση με|σε συγκριση με|εναντι|απο|επι)\s+(.+)/u);
  const localRecipients=recipients(scope),recipient=localRecipients.length===1?localRecipients[0]:localRecipients.length>1?'?':/\bfor\b|(?:^|\s)για\s/u.test(scope)?'?':fallbackRecipient;
  return {...q,metric,recipient,direction,kind,operator,rate:rateBasis(scope),basis:basis&&!/^(?:today|now|σημερα|τωρα|\d{4}-\d{2}-\d{2})(?:\s|$)/u.test(basis[1])?basisWords(basis[1].split(/\s+(?:for|today|now|για|σημερα|τωρα)\b/u)[0]):''};
 });
}
export function quantitativeIssues(text,witness,claim){
 const source=relations(witness,claim,true),shown=relations(text,claim,false),issues=[];
 // A unit must not disappear merely because the same bare integer also occurs
 // as an age/version elsewhere. Exempt only actual occurrences of the bound
 // entity/audience label and ISO dates, not all equal-valued numbers.
 const raw=fold(text),covered=[...dates(raw),...literals(raw).out.map(q=>[q.start,q.end])];
 for(const facet of [claim.subject,claim.audience,claim.when]){
  const phrase=fold(facet);if(!phrase)continue;let from=0,index;
  while((index=raw.indexOf(phrase,from))>=0){covered.push([index,index+phrase.length]);from=index+phrase.length;}
 }
 for(const m of raw.matchAll(/(?<![\p{L}\p{N}.,])[+-]?\d+(?:[.,]\d+)*/gu)){
  if(covered.some(([a,b])=>m.index>=a&&m.index+m[0].length<=b))continue;
  const near=raw.slice(Math.max(0,m.index-35),m.index+m[0].length+35);
  if(metrics(near).length||down.test(near)||up.test(near))issues.push('QUANTITY_UNIT_REQUIRED');
 }
 for(const q of shown){
  if(q.bad||!q.metric||q.recipient==='?'){issues.push('QUANTITY_RELATION_AMBIGUOUS');continue;}
  const matches=source.filter(s=>!s.bad&&s.recipient!=='?'&&s.recipient===q.recipient&&s.metric===q.metric&&s.value===q.value&&s.unit===q.unit&&s.kind===q.kind&&s.direction===q.direction&&s.operator===q.operator&&s.rate===q.rate&&s.basis===q.basis);
  if(!matches.length)issues.push('QUANTITY_NOT_BOUND_TO_SOURCE_RELATION');
 }
 return [...new Set(issues)];
}
