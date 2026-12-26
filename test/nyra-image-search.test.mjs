import test from 'node:test';
import assert from 'node:assert/strict';
import { extractImageSearch, imageCandidates, stageImageCover, publicImageLink } from '../supabase/functions/nyra-api/lib/image-search.mjs';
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
