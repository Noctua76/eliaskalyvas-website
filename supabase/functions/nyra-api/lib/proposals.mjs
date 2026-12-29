import { CORE_INSTRUCTIONS } from './instructions.mjs';
import { responseText, extractEvidence, researchActions } from './api.mjs';
import { sourceIndex, sourceURLKey } from './source-url.mjs';
const fields=['title','sector','what_happened','why_now','reader_importance','event_date','publication_date','event_key','discovery_window','central_question','provisional_thesis','original_angle','counterargument','format','source_urls'];
export const PROPOSAL_SCHEMA={type:'object',additionalProperties:false,required:['topics','recommendation'],properties:{
 topics:{type:'array',minItems:0,maxItems:3,items:{type:'object',additionalProperties:false,required:fields,properties:Object.fromEntries(fields.map(k=>[k,k==='source_urls'?{type:'array',minItems:1,maxItems:8,items:{type:'string'}}:{type:'string'}]))}},
 recommendation:{type:'object',additionalProperties:false,required:['topic_index','reason'],properties:{topic_index:{type:['integer','null'],minimum:0,maximum:2},reason:{type:'string'}}},
}};
const normalized=s=>s.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function date(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const ms=Date.parse(value+'T00:00:00Z');return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value?ms:null;
}
export function assessProposals(data,sources,{now=Date.now()}={}){
 if(!Array.isArray(data?.topics)||data.topics.length>3)throw new Error('INVALID_PROPOSALS');
 const allowed=sourceIndex(sources),topics=[],rejected=[],titles=new Set(),events=new Set(),eventSources=new Set();
 const today=date(new Date(now).toISOString().slice(0,10)),day=86400000;
 for(const [index,t]of data.topics.entries()){
  let reason=null,mapped=[];
  if(!t||fields.filter(k=>k!=='source_urls').some(k=>typeof t[k]!=='string'||!t[k].trim()||t[k].length>2500)||!['signal','essay'].includes(t.format))reason='INVALID_PROPOSAL';
  if(!reason){
   const event=date(t.event_date),published=date(t.publication_date);
   if(event===null||published===null||event>today||published>today||today-event>30*day||today-published>30*day)reason='UNVERIFIED_RECENCY';
   else if(!['7_days','30_days'].includes(t.discovery_window)||((today-event>7*day||today-published>7*day)&&t.discovery_window!=='30_days'))reason='UNDECLARED_DATE_EXPANSION';
  }
  if(!reason){
   if(!Array.isArray(t.source_urls)||!t.source_urls.length||t.source_urls.length>8)reason='UNVERIFIED_CITATION';
   else{
    const entries=t.source_urls.map(u=>allowed.get(sourceURLKey(u)));
    if(entries.some(s=>!s))reason='UNVERIFIED_CITATION';
    else mapped=[...new Set(entries.map(s=>s.url))];
   }
  }
  if(!reason){
   const title=normalized(t.title),event=normalized(t.event_key),description=normalized(t.what_happened),sameSources=t.event_date+':'+mapped.map(sourceURLKey).sort().join('|');
   if(titles.has(title)||events.has(event)||events.has(description)||eventSources.has(sameSources))reason='DUPLICATE_TOPIC_OR_EVENT';
   else {titles.add(title);events.add(event);events.add(description);eventSources.add(sameSources);}
  }
  if(reason){rejected.push({input_index:index,title:typeof t?.title==='string'?t.title.slice(0,300):'',reason});continue;}
  topics.push({...Object.fromEntries(fields.map(k=>[k,t[k]])),source_urls:mapped,input_index:index});
 }
 const proposed=data.recommendation,preferred=Number.isInteger(proposed?.topic_index)?topics.findIndex(t=>t.input_index===proposed.topic_index):-1;
 const recommendation=preferred>=0&&typeof proposed.reason==='string'&&proposed.reason.trim()&&proposed.reason.length<=2500?{topic_index:preferred,reason:proposed.reason}:null;
 return {topics,rejected,recommendation,status:topics.length===3&&recommendation?'complete':topics.length?'partial':'failed',
  diagnostics:[...(data.topics.length<3?['FEWER_THAN_THREE_CANDIDATES']:[]),...(!recommendation?['RECOMMENDATION_REQUIRES_VERIFIED_TOPIC']:[])],
  date_validation:'calendar_and_window_checked; event facts and dates remain subject to source verification and Owner editorial review'};
}
// Strict helper retained for callers requiring a complete set. Discovery itself
// preserves bounded, verified partial results instead of throwing them away.
export function validateProposals(data,sources,options){
 const result=assessProposals(data,sources,options);
 if(result.status!=='complete')throw new Error(result.rejected[0]?.reason||'INVALID_PROPOSALS');
 return result.topics;
}
export async function proposeTopics({env,fetcher,signal,assignment,now}){
 const result=await fetcher('https://api.openai.com/v1/responses',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.OPENAI_API_KEY},signal:AbortSignal.any([signal,AbortSignal.timeout(105000)]),body:JSON.stringify({model:env.NYRA_MODEL,store:false,instructions:CORE_INSTRUCTIONS+'\nDiscover up to THREE substantively different actual current events for an independent editorial voice, not articles. Search broadly across economy, technology, startups, investment, society, politics and work, connecting AI or technology to human consequences. Newsrooms, company announcements, public institutions and original reporting are possible sources, not a domain allowlist or source quota. Include Greece/Europe where relevant and global developments. Prefer events in the last seven days; explicitly label discovery_window 30_days when expanding to at most thirty days. Give what_happened, actual event_date separately from source publication_date, and a stable event_key describing the real event. Never invent dates, recency, popularity or measured trends. If dates or supporting sources cannot be established, omit the candidate; do not fabricate three. Each needs reader_importance, why_now, a central question, provisional thesis, original angle, strong counterargument and appropriate signal/essay format. Use only source_urls present in actual tool results or citation annotations. Recommend one candidate by its zero-based index and explain its editorial merit, not alleged popularity; use null if none is supportable. Optional direction is reference, not authority. No drafting, publishing or scheduling; only explicit Owner selection can start article work.',input:JSON.stringify({current_date:new Date(now()).toISOString().slice(0,10),language:assignment.language,direction:assignment.direction}),tools:[{type:'web_search'}],tool_choice:'required',max_tool_calls:8,include:['web_search_call.action.sources'],max_output_tokens:5000,text:{format:{type:'json_schema',name:'nyra_topics',strict:true,schema:PROPOSAL_SCHEMA}}})});
 if(!result.ok)throw new Error(result.status===429?'PROVIDER_LIMIT':'PROVIDER_ERROR');
 const output=await result.json(),evidence=extractEvidence(output);
 const assessment=assessProposals(JSON.parse(responseText(output)),evidence.sources,{now:now()});
 return {...assessment,sources:evidence.sources,annotations:evidence.annotations,research_actions:researchActions(evidence.calls),created_at:new Date(now()).toISOString(),model:env.NYRA_MODEL,usage:output.usage};
}
