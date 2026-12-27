import test from 'node:test';
import assert from 'node:assert/strict';
import { extractImageSearch, imageCandidates, stageImageCover, publicImageLink, collectCommonsImages, commonsFile } from '../supabase/functions/nyra-api/lib/image-search.mjs';
import { advanceState, publicWork } from '../supabase/functions/nyra-api/lib/workspace.mjs';
import { presentationRightsTransition, emptyPresentation } from '../supabase/functions/nyra-api/lib/presentation.mjs';
import { usageCost } from '../supabase/functions/nyra-api/lib/costs.mjs';

const image=(n,extra={})=>({type:'image_result',image_url:`https://images.example.org/${n}.jpg`,source_website_url:`https://example.org/photo/${n}`,caption:`Cover ${n}`,image_width:1200,image_height:800,...extra});
const response=(results,extra={})=>({output:[{id:'search-images',type:'web_search_call',status:'completed',results,...extra}]});

test('only completed tool results yield bounded, unique, explicitly unverified image candidates',()=>{
 const result=extractImageSearch(response([image(1),image(1),image(2),image(3),image(4)]));
 assert.equal(result.status,'THREE_CANDIDATES_RETURNED');assert.equal(result.returned,3);
 assert.deepEqual(result.candidates.map(c=>c.caption),['Cover 1','Cover 2','Cover 3']);
 assert(result.candidates.every(c=>c.rights_status==='UNVERIFIED'&&c.file_verified===false&&c.search_call_id==='search-images'));
 assert(!JSON.stringify(result).includes('rights_confirmed'));
 for(const status of ['in_progress','failed','incomplete'])assert.equal(extractImageSearch(response([image(1)],{status})).returned,0);
 assert.equal(extractImageSearch({output:[{type:'message',content:[{text:JSON.stringify(image(1))}]}]}).returned,0);
});
test('untrusted URLs, private destinations and credential-bearing image links are excluded',()=>{
 for(const url of ['http://example.org/a.jpg','javascript:alert(1)','data:image/png;base64,abc','https://user:pass@example.org/a','https://127.0.0.1/a','https://2130706433/a','https://localhost/a','https://host.internal/a','https://example.org:9000/a','https://example.org/a?token=private','https://example.org/a?X-Amz-Signature=private']){
  assert.equal(publicImageLink(url),'',url);
  assert.equal(extractImageSearch(response([image(1,{image_url:url})])).returned,0,url);
  assert.equal(extractImageSearch(response([image(1,{source_website_url:url})])).returned,0,url);
 }
 assert.equal(publicImageLink('https://images.example.org/a.jpg#fragment'),'https://images.example.org/a.jpg');
 assert.equal(extractImageSearch(response([image(1),image(1,{image_url:image(1).image_url+'#duplicate'})])).returned,1);
});
test('missing results remain partial; captions and index dimensions never assert file verification or licensing',()=>{
 for(const bad of [null,{}, {output:{}}, {output:[null]},response(null)])assert.equal(extractImageSearch(bad).returned,0);
 const r=extractImageSearch(response([image(1,{caption:'x'.repeat(1500),image_width:-1,image_height:1.2,thumbnail_url:'javascript:bad',license_name:'CC0',rights_confirmed:true})]));
 assert.equal(r.status,'PARTIAL_RESULTS');assert.equal(r.candidates[0].caption.length,1000);
 assert.equal(r.candidates[0].index_width,null);assert.equal(r.candidates[0].index_height,null);assert.equal(r.candidates[0].thumbnail_url,'');
 assert.equal(r.candidates[0].license_name,undefined);assert.equal(r.candidates[0].file_verified,false);
 assert.equal(extractImageSearch(response([image(1)],{id:undefined})).returned,0);
});
test('image candidates survive research, drafting and public persistence without a signed ticket leak',()=>{
 const image_search=extractImageSearch(response([image(1),image(2),image(3)]));
 const research={image_search,ticket:'private-ticket',report:'Research'};
 const researched=advanceState({drafts:[]},'research',research,false);
 const drafted=advanceState(researched,'draft',{article:{title:'Draft'},run:{id:'draft-1'},assignment:{language:'gr'}},false);
 assert.deepEqual(drafted.drafts[0].research.image_search,image_search);
 const published=publicWork({state:drafted,model:'gpt-6.1-sol',budget:3});
 assert.deepEqual(published.state.drafts[0].research.image_search,image_search);assert(!JSON.stringify(published).includes('private-ticket'));
});
test('one cover selection clears all earlier attribution and cannot carry publication rights',()=>{
 const [candidate]=extractImageSearch(response([image(1)])).candidates;
 const cover=stageImageCover({...candidate,creator:'Untrusted',rights_confirmed:true,rights_basis:'owned'});
 assert.equal(cover.rights_confirmed,false);assert.equal(cover.creator,'');assert.equal(cover.license_name,'');assert.equal(cover.alt,'');assert.equal(cover.caption,'');assert.equal(cover.rights_basis,null);
 const prior={...emptyPresentation(),cover:{...cover,image_url:'https://example.org/old.jpg',rights_confirmed:true}};
 assert.equal(presentationRightsTransition(prior,{...prior,cover},{confirmRights:true}).cover.rights_confirmed,false);
 assert.throws(()=>stageImageCover({image_url:'javascript:bad'}),/INVALID_IMAGE_CANDIDATE/);
 assert.deepEqual(imageCandidates({candidates:[candidate,{image_url:'javascript:bad'}]}),[candidate]);
});
test('image-search tool calls stay in the existing metered web-search accounting',()=>{
 const result={...response([image(1)]),usage:{input_tokens:100,output_tokens:20}};
 assert.equal(usageCost('gpt-6.1-sol',result).search_calls,1);
 assert(usageCost('gpt-6.1-sol',result).usd>=.01);
});
const commons=n=>'https://commons.wikimedia.org/wiki/File:Candidate_'+n+'.jpg';
const commonsPacket=()=>({cited_urls:[commons(1),commons(2),commons(3)],research_actions:[{id:'real-tool-search',status:'completed',type:'search',source_urls:[1,2,3].map(commons)}],image_search:{requested:3,returned:0,status:'NO_VERIFIED_TOOL_RESULTS',candidates:[]}});
function metadata(title,extra={}){return {query:{pages:{1:{ns:6,title,imageinfo:[{url:'https://upload.wikimedia.org/wikipedia/commons/a/ab/'+encodeURIComponent(title.slice(5))+'.jpg',sha1:'a'.repeat(40),size:1234,width:1200,height:800,extmetadata:{Artist:{value:'<a href="https://creator.invalid">A creator</a>'},LicenseShortName:{value:'CC BY 2.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by/2.0/'},AttributionRequired:{value:'true'}},...extra}]}}}};}
test('tool-discovered Commons file pages yield at most three source-bound candidates and metadata receipts',async()=>{
 const requests=[],packet=commonsPacket(),r=await collectCommonsImages(packet,{now:()=>Date.parse('2026-12-27T20:00:00Z'),fetcher:async(url,init)=>{
  requests.push({url,init});const u=new URL(url);assert.equal(u.origin,'https://commons.wikimedia.org');assert.equal(u.pathname,'/w/api.php');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');assert.equal(init.headers.Authorization,undefined);return Response.json(metadata(u.searchParams.get('titles')));
 }});
 assert.equal(requests.length,3);assert.equal(r.returned,3);assert.equal(r.metadata_receipts.length,3);assert.equal(r.status,'THREE_CANDIDATES_RETURNED');
 for(const receipt of r.metadata_receipts){assert.equal(receipt.status,'captured');assert.match(receipt.sha256,/^[a-f0-9]{64}$/);assert.equal(receipt.declared_metadata.creator,'A creator');assert.equal(receipt.candidate.file_verified,false);assert.equal(receipt.candidate.rights_status,'UNVERIFIED');assert.equal(receipt.candidate.search_call_id,'real-tool-search');}
 assert.equal(imageCandidates(r).length,3);assert.equal(stageImageCover(r.candidates[0]).rights_confirmed,false);
});
test('prose URLs, incomplete tool actions and unsupported Commons routes never trigger metadata fetches',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('must not fetch');};
 for(const packet of [{report:commons(1),cited_urls:[commons(1)]},{...commonsPacket(),research_actions:[]},{...commonsPacket(),research_actions:[{status:'failed',source_urls:[commons(1)]}]}])assert.equal((await collectCommonsImages(packet,{fetcher})).returned,0);
 for(const u of ['https://evil.test/wiki/File:A.jpg','https://commons.wikimedia.org.evil.test/wiki/File:A.jpg','https://user:pass@commons.wikimedia.org/wiki/File:A.jpg','http://commons.wikimedia.org/wiki/File:A.jpg','https://commons.wikimedia.org/w/api.php?titles=File:A.jpg',commons(1)+'?token=secret'])assert.equal(commonsFile(u),null,u);
 assert.equal(calls,0);assert.equal(commonsFile('https://commons.wikimedia.org/wiki/File%3ACandidate_1.jpg'),'File:Candidate 1.jpg');
});
test('metadata failures remain explicit gaps and cannot confer file or publication verification',async()=>{
 for(const reply of [()=>new Response('redirect',{status:302,headers:{location:'https://127.0.0.1/'}}),()=>Response.json(metadata('File:Wrong.jpg')),()=>Response.json(metadata('File:Candidate 1.jpg',{url:'https://127.0.0.1/image.jpg'})),()=>Response.json(metadata('File:Candidate 1.jpg',{sha1:'invalid'})),()=>new Response('x'.repeat(100001),{headers:{'content-type':'application/json'}})]){
  const p=commonsPacket();p.cited_urls=[commons(1)];let n=0;const r=await collectCommonsImages(p,{fetcher:async()=>{n++;return reply();}});assert.equal(n,1);assert.equal(r.returned,0);assert.equal(r.metadata_receipts[0].status,'unavailable');
 }
});
test('previous candidates are retained and metadata fallback neither duplicates nor replaces a full set',async()=>{
 const p=commonsPacket();p.image_search={returned:1,candidates:[{...image(1),source_url:commons(1),image_url:'https://images.example.org/1.jpg',search_call_id:'prior'}]};let n=0;
 const r=await collectCommonsImages(p,{fetcher:async url=>{n++;return Response.json(metadata(new URL(url).searchParams.get('titles')));}});
 assert.equal(r.returned,3);assert.equal(n,2);assert.equal(r.candidates[0].image_url,p.image_search.candidates[0].image_url);
 const full={...p,image_search:r};assert.equal(await collectCommonsImages(full,{fetcher:async()=>{throw Error('do not refetch');}}),r);
});
