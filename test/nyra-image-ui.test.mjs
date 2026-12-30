import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {JSDOM} from 'jsdom';
import {emptyPresentation} from '../supabase/functions/nyra-api/lib/presentation.mjs';
import {extractImageSearch} from '../supabase/functions/nyra-api/lib/image-search.mjs';
const require=createRequire(import.meta.url);
const search=extractImageSearch({output:[{id:'search-1',type:'web_search_call',status:'completed',results:[1,2,3].map(n=>({type:'image_result',image_url:`https://images.example.org/${n}.jpg`,source_website_url:`https://example.org/${n}`,caption:`Image <${n}>`}))}]});
const props=()=>({gr:true,workId:'work-a',draft:{run:{id:'draft-a'},assignment:{language:'gr'},article:{title:'Title',summary:'Summary'},presentation:{...emptyPresentation(),tags:['Topic'],hashtags:['#Topic'],cover:{...emptyPresentation().cover,image_url:'https://example.org/old.jpg',creator:'Old owner',license_name:'Old license',rights_confirmed:true}},research:{image_search:search}},index:0,busy:false,status:{},onSave:async()=>{}});
async function mounted(run){
 const dir=await mkdtemp(join(tmpdir(),'nyra-image-ui-')),file=join(dir,'panel.mjs');
 const result=await build({entryPoints:[new URL('../src/operations/NyraPresentation.jsx',import.meta.url).pathname],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'same-react',setup(b){b.onResolve({filter:/^react$/},()=>({path:require.resolve('react'),external:true}));}}]});
 await writeFile(file,result.outputFiles[0].text);const Panel=(await import(pathToFileURL(file))).default;
 const dom=new JSDOM('<div id="root"></div>',{url:'https://unit.invalid'}),old={window:globalThis.window,document:globalThis.document,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};let root;
 try{globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;const {createRoot}=await import('react-dom/client');root=createRoot(document.getElementById('root'));
  const render=async p=>act(async()=>root.render(React.createElement(Panel,p)));
  const click=async text=>act(async()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent===text);assert(b,`Missing button: ${text}`);b.click();});
  await run({render,click,dom});
 }finally{if(root)await act(async()=>root.unmount());Object.assign(globalThis,old);dom.window.close();await rm(dir,{recursive:true,force:true});}
}
test('three real-source candidates load no images until explicit preview, escape captions, and preserve the save boundary',async()=>mounted(async({render,click})=>{
 const p=props(),saved=[];p.onSave=async data=>saved.push(data);await render(p);
 assert.equal(document.querySelectorAll('.nyra-image-grid article').length,3);assert.equal(document.querySelectorAll('img').length,0);assert(document.body.textContent.includes('Image <1>'));assert.equal(document.querySelectorAll('script').length,0);
 await click('Προεπισκόπηση εικόνας');assert.equal(document.querySelectorAll('img').length,1);assert.equal(document.querySelector('img').getAttribute('referrerpolicy'),'no-referrer');
 await click('Επιλογή ως εξώφυλλο');assert.equal(saved.length,0);assert.equal(document.querySelectorAll('[aria-pressed=true]').length,1);assert.equal(document.querySelector('input[type=checkbox]').checked,false);
 await click('Αποθήκευση παρουσίασης — χωρίς χρέωση AI');assert.equal(saved.length,1);assert.equal(saved[0].presentation.cover.image_url,search.candidates[0].image_url);assert.equal(saved[0].presentation.cover.creator,'');assert.equal(saved[0].confirm_rights,false);assert.deepEqual(saved[0].presentation.tags,['Topic']);
}));
test('switching work clears preview/selection, old work stays usable, and search failure is not hidden',async()=>mounted(async({render,click,dom})=>{
 const p=props();await render(p);await click('Προεπισκόπηση εικόνας');
 await act(async()=>document.querySelector('img').dispatchEvent(new dom.window.Event('error')));assert(document.body.textContent.includes('Η εξωτερική προεπισκόπηση δεν είναι διαθέσιμη'));
 await click('Επιλογή ως εξώφυλλο');
 await render({...p,workId:'work-b',draft:{...p.draft,run:{id:'draft-b'},research:{image_search:{candidates:[]}}}});
 assert.equal(document.querySelectorAll('img').length,0);assert.equal(document.querySelectorAll('[aria-pressed=true]').length,0);assert(document.body.textContent.includes('Επιστράφηκαν 0 από τις 3'));
 await render({...p,workId:'historical',draft:{...p.draft,run:{id:'old-draft'},research:{}}});assert(document.body.textContent.includes('Αυτή η παλαιότερη εργασία'));assert.equal(document.querySelectorAll('.nyra-image-grid article').length,0);
}));
test('restored images stay private and the share card previews the selected cover beside its text',async()=>mounted(async({render,click,dom})=>{
 const p=props(),saved=[];
 const candidates=[1,2,3].map(n=>({
  image_url:`https://upload.wikimedia.org/wikipedia/commons/${n}.jpg`,
  source_url:`https://commons.wikimedia.org/wiki/File:${n}.jpg`,
  citation_research_id:'initial-research',caption:`Image ${n}`,
 }));
 p.draft.research={image_search:{candidates:[]}};
 p.draft.presentation={...p.draft.presentation,share_title:'Sharing title',share_description:'Sharing description'};
 p.restoreImages=async()=>({candidates});
 p.onSave=async data=>saved.push(data);
 await render(p);
 assert.equal(document.querySelectorAll('.nyra-image-grid article').length,0);
 await click('Ανάκτηση εικόνων από την πρώτη έρευνα · χωρίς χρέωση AI');
 assert.equal(document.querySelectorAll('.nyra-image-grid article').length,3);
 assert.equal(document.querySelectorAll('img').length,0);
 await click('Επιλογή ως εξώφυλλο');
 await click('Εμφάνιση εικόνας στην κάρτα');
 const card=document.querySelector('.nyra-share-preview'),img=card.querySelector('img');
 assert.equal(img.src,candidates[0].image_url);
 assert.equal(img.referrerPolicy??img.getAttribute('referrerpolicy'),'no-referrer');
 assert.equal(card.querySelector('h4').textContent,'Sharing title');
 assert(card.textContent.includes('Sharing description'));
 assert.equal(document.querySelector('input[type=checkbox]').checked,false);
 assert.equal(saved.length,0);
 await act(async()=>img.dispatchEvent(new dom.window.Event('error')));
 assert.equal(card.querySelector('img'),null);
 assert(card.textContent.includes('Η εικόνα δεν φορτώθηκε'));
 await render({...p,workId:'another-work',restoreImages:undefined});
 assert.equal(document.querySelectorAll('.nyra-image-grid article').length,0);
 assert.equal(document.querySelector('.nyra-share-preview img'),null);
}));
test('retrying a partial restore keeps existing candidates and adds newly available files',async()=>mounted(async({render,click})=>{
 const p=props();
 const candidates=[1,2,3].map(n=>({
  image_url:`https://upload.wikimedia.org/wikipedia/commons/${n}.jpg`,
  source_url:`https://commons.wikimedia.org/wiki/File:${n}.jpg`,
  citation_research_id:'initial-research',caption:`Image ${n}`,
 }));
 p.draft.research={image_search:{candidates:[]}};
 let attempts=0;
 p.restoreImages=async()=>({candidates:attempts++===0 ? candidates.slice(0,2) : candidates.slice(2)});
 await render(p);
 await click('Ανάκτηση εικόνων από την πρώτη έρευνα · χωρίς χρέωση AI');
 assert.equal(document.querySelectorAll('.nyra-image-grid article').length,2);
 await click('Επιλογή ως εξώφυλλο');
 await click('Ανάκτηση εικόνων από την πρώτη έρευνα · χωρίς χρέωση AI');
 assert.equal(document.querySelectorAll('.nyra-image-grid article').length,3);
 assert.equal(document.querySelectorAll('.nyra-image-grid [aria-pressed=true]').length,1);
}));
