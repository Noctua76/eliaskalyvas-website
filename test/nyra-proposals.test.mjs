import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceURLKey} from '../supabase/functions/nyra-api/lib/source-url.mjs';
import {assessProposals,validateProposals,proposeTopics} from '../supabase/functions/nyra-api/lib/proposals.mjs';
import {extractEvidence} from '../supabase/functions/nyra-api/lib/api.mjs';
import {judged,shortlist,supportedSources,searchResults} from './proposal-fixture.mjs';
const now=Date.parse('2026-12-29T12:00:00Z');
const sources=supportedSources([0,1,2].map(i=>({url:`https://news.example/event-${i}?id=${i}`,title:'Synthetic source '+i})));
const topic=i=>judged({title:'Different topic '+i,sector:['work','investment','education'][i],what_happened:'Actual distinct event '+i,why_now:'Decision announced this week',reader_importance:'A consequence for readers',event_date:'2026-12-28',publication_date:'2026-12-29',event_key:'event '+i,discovery_window:'7_days',central_question:'Who decides?',provisional_thesis:'A position',original_angle:'A connection',counterargument:'A credible alternative',format:'signal',source_urls:[sources[i].url]});
const data=()=>shortlist([0,1,2].map(topic),{topic_index:1,reason:'The strongest reader consequence, not a popularity measurement.'});
const assess=d=>assessProposals(d,sources,{now});
const response=d=>({id:'synthetic',status:'completed',usage:{input_tokens:100,output_tokens:100},output:[{type:'web_search_call',id:'s',status:'completed',action:{type:'search',sources},results:searchResults(sources)},{type:'message',content:[{type:'output_text',text:JSON.stringify(d),annotations:[]}]}]});
test('safe URL equivalence maps only verified resources, preserves meaningful URL distinctions',()=>{
 assert.notEqual(sourceURLKey('https://news.example/#/article-a'),sourceURLKey('https://news.example/#/article-b'));
 assert.equal(sourceURLKey('https://news.example/a?q=a%20b&utm_source=x'),sourceURLKey('https://news.example/a?q=a%20b'));
 assert.equal(sourceURLKey('https://NEWS.example:443/a?utm_source=x#part'),sourceURLKey('https://news.example/a'));
 assert.equal(sourceURLKey('https://news.example/a?gclid=x&id=3'),sourceURLKey('https://news.example/a?id=3'));
 for(const other of ['http://news.example/a','https://www.news.example/a','https://news.example/A','https://news.example/a/','https://news.example/a?id=2'])assert.notEqual(sourceURLKey('https://news.example/a'),sourceURLKey(other));
 for(const invalid of ['javascript:alert(1)','https://user:password@news.example/a','not a URL'])assert.equal(sourceURLKey(invalid),null);
 const d=data();d.topics[0].source_urls=[sources[0].url+'&utm_medium=social#section'];
 assert.equal(assess(d).topics[0].source_urls[0],sources[0].url);
});
test('citation annotations work without action.sources and support the nested citation wrapper',()=>{
 const r=response(data());delete r.output[0].action.sources;
 r.output[1].content[0].annotations=[{type:'url_citation',url:sources[0].url,title:'Flat'},{type:'url_citation',url_citation:{url:sources[1].url,title:'Nested'}}];
 const e=extractEvidence(r);assert.equal(e.sources.length,2);assert.equal(e.annotations[1].title,'Nested');
 assert(!e.sources.some(s=>s.url===sources[2].url)); // JSON source_urls are not tool evidence.
 r.output[0].status='failed';assert.throws(()=>extractEvidence(r),/RESEARCH_WITHOUT_SOURCES/);
});
test('failed search result sources cannot enter evidence through another completed call',()=>{
 const r=response(data());r.output.unshift({type:'web_search_call',id:'failed',status:'failed',action:{sources:[{url:'https://fabricated.example/a'}]}});
 assert(!extractEvidence(r).sources.some(s=>s.url.includes('fabricated')));
});
test('mixed response retains valid candidates and original recommendation mapping without full success',()=>{
 const d=data();d.topics[0].source_urls=['https://fabricated.example/a'];const r=assess(d);
 assert.equal(r.status,'partial');assert.equal(r.topics.length,2);assert.equal(r.rejected[0].reason,'UNVERIFIED_CITATION');assert.equal(r.recommendation.topic_index,0);
 assert.equal(r.topics[0].input_index,1);assert.equal(d.topics.length,3);assert.throws(()=>validateProposals(d,sources,{now}),/UNVERIFIED_CITATION/);
});
test('duplicate titles and distinct titles for the same underlying event are rejected',()=>{
 for(const change of [d=>d.topics[1].title=' '+d.topics[0].title.toUpperCase()+'! ',d=>d.topics[1].event_key=d.topics[0].event_key,d=>{d.topics[1].source_urls=d.topics[0].source_urls;d.topics[1].reader_claim.source_url=d.topics[0].source_urls[0];}]){
  const d=data();change(d);const r=assess(d);assert.equal(r.status,'partial');assert.equal(r.rejected[0].reason,'DUPLICATE_TOPIC_OR_EVENT');
 }
});
test('missing, future, impossible and stale dates cannot masquerade as current developments',()=>{
 for(const value of ['', '2026-12-30','2026-11-01','2026-02-30']){
  const d=data();d.topics[0].event_date=value;assert.equal(assess(d).rejected[0].reason,value===''?'INVALID_PROPOSAL':'UNVERIFIED_RECENCY');
 }
 const d=data();d.topics[0].event_date='2026-12-15';assert.equal(assess(d).rejected[0].reason,'UNDECLARED_DATE_EXPANSION');
 d.topics[0].discovery_window='30_days';d.topics[0].ongoing_relevance='The announced measure is being implemented this week.';assert.equal(assess(d).status,'complete');
 d.topics[0].publication_date='2026-10-01';assert.equal(assess(d).rejected[0].reason,'UNVERIFIED_RECENCY');
});
test('a rejected recommendation never points to another accepted candidate by accident',()=>{
 const d=data();d.topics[1].source_urls=['https://fabricated.example/a'];const r=assess(d);assert.equal(r.recommendation,null);assert(r.diagnostics.includes('RECOMMENDATION_REQUIRES_VERIFIED_TOPIC'));
 const empty=assess({topics:[],recommendation:{topic_index:null,reason:null},no_topics_reason:null});assert.equal(empty.status,'failed');assert.equal(empty.topics.length,0);
});
test('one bounded provider request returns partial diagnostic and accounting data without retry or drafting',async()=>{
 const d=data();d.topics[2].source_urls=['https://fabricated.example/a'];let calls=0;
 const r=await proposeTopics({env:{NYRA_MODEL:'gpt-6.1-sol',OPENAI_API_KEY:'synthetic'},assignment:{language:'gr',direction:''},now:()=>now,signal:new AbortController().signal,fetcher:async(url,init)=>{
  calls++;assert.equal(url,'https://api.openai.com/v1/responses');const b=JSON.parse(init.body);assert.equal(b.max_tool_calls,8);assert.equal(b.tools[0].type,'web_search');assert(!b.tools[0].filters);assert.match(b.instructions,/Owner selection/);return Response.json(response(d));
 }});
 assert.equal(calls,1);assert.equal(r.status,'partial');assert.equal(r.topics.length,2);assert.equal(r.usage.input_tokens,100);assert.equal(r.research_actions.length,1);
});
