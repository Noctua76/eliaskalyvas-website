import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {JSDOM} from 'jsdom';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';

test('actual Admin + SDK restore, tabs, transient outage, logout and AAL1 remount use synthetic auth only',async()=>{
 const browser=new JSDOM('<div id="root"></div>',{url:'https://local-ui.example/en/admin/'}),saved={};
 for(const name of ['window','document','navigator','HTMLElement','FormData','localStorage','sessionStorage']){saved[name]=Object.getOwnPropertyDescriptor(globalThis,name);Object.defineProperty(globalThis,name,{value:browser.window[name],configurable:true});}
 const priorConsoleError=console.error,warnings=[];console.error=(...args)=>{warnings.push(args.join(' '));};
 const priorFetch=globalThis.fetch,priorAct=globalThis.IS_REACT_ACT_ENVIRONMENT;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const owner='11111111-1111-4111-8111-111111111111',factor='22222222-2222-4222-8222-222222222222';
 const user={id:owner,email:'synthetic@example.test',aud:'authenticated',role:'authenticated',factors:[{id:factor,factor_type:'totp',status:'verified'}]};
 const jwt=aal=>[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:owner,aal,exp:Math.floor(Date.now()/1000)+3600,amr:[]})).toString('base64url'),Buffer.from('synthetic-signature').toString('base64url')].join('.');
 const session=aal=>({access_token:jwt(aal),refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user});
 let offline=false,revoked=false,logout=0,password=0,privateReads=0;
 globalThis.fetch=async(url,init={})=>{
  const u=new URL(String(url)),headers=new Headers(init.headers),bearer=headers.get('authorization');
  if(u.origin==='https://auth.synthetic.test'){
   if(u.pathname==='/auth/v1/user')return revoked?Response.json({code:'session_not_found',msg:'Revoked synthetic session'},{status:401}):Response.json(user);
   if(u.pathname==='/auth/v1/logout'){logout++;return Response.json({});}
   if(u.pathname==='/auth/v1/token'){password++;return Response.json(session('aal1'));}
  }
  if(u.origin==='https://admin.synthetic.test'){
   if(u.pathname==='/admin/identity')return offline?Response.json({error:'SERVICE_UNAVAILABLE'},{status:503}):Response.json({id:owner,mfa:JSON.parse(Buffer.from(bearer.split(' ')[1].split('.')[1],'base64url')).aal==='aal2'});
   privateReads++;
   if(u.pathname==='/admin/data')return Response.json({messages:[],meetings:[],jobs:[],audit:[]});
   if(u.pathname==='/admin/settings')return Response.json({settings:{timezone:'Europe/Athens'},hours:[],blocks:[]});
  }
  throw new Error('UNEXPECTED_NETWORK_TARGET');
 };
 const server=await createServer({configFile:false,define:Object.fromEntries(Object.entries({VITE_SUPABASE_URL:'https://auth.synthetic.test',VITE_SUPABASE_PUBLISHABLE_KEY:'synthetic-key',VITE_ADMIN_API_URL:'https://admin.synthetic.test'}).map(([k,v])=>['import.meta.env.'+k,JSON.stringify(v)])),server:{middlewareMode:true,hmr:false},appType:'custom'});
 let root,client;
 const flush=()=>act(async()=>{await new Promise(r=>setTimeout(r,15));});
 const wait=async selector=>{for(let i=0;i<60&&!document.querySelector(selector);i++)await flush();assert(document.querySelector(selector),'Missing '+selector);};
 try{
  const {default:Admin}=await server.ssrLoadModule('/src/operations/Admin.jsx');
  const {ownerClient}=await server.ssrLoadModule('/src/operations/owner-session.mjs');
  window.localStorage.setItem('sb-auth-auth-token',JSON.stringify(session('aal2')));
  client=ownerClient(createClient,'https://auth.synthetic.test','synthetic-key');
  const mount=async()=>{root=createRoot(document.querySelector('#root'));await act(async()=>root.render(React.createElement(Admin,{lang:'en'})));};
  await mount();await wait('.ops-admin-bar');assert.equal(password,0);assert.equal(logout,0);
  await act(async()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='Meetings').click());assert(document.querySelector('.ops-admin-bar'));assert.equal(logout,0);
  await act(async()=>root.unmount());await mount();await wait('.ops-admin-bar');assert.equal(password,0);assert.equal(logout,0);
  offline=true;await act(async()=>root.unmount());await mount();await wait('.ops-panel[role="status"] button');assert(!document.querySelector('.ops-admin-bar'));assert(window.localStorage.getItem('sb-auth-auth-token'));assert.equal(logout,0);
  offline=false;await act(async()=>document.querySelector('.ops-panel[role="status"] button').click());await wait('.ops-admin-bar');
  await act(async()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='Sign out').click());await wait('#owner-login');assert.equal(logout,1);assert.equal(window.localStorage.getItem('sb-auth-auth-token'),null);
  const form=document.querySelector('#owner-login'),oldEmail=document.querySelector('#owner-email');assert.equal(form.method,'post');assert.equal(form.elements.email.autocomplete,'username');assert.equal(form.elements.password.autocomplete,'current-password');
  form.elements.email.value='synthetic@example.test';form.elements.password.value='SYNTHETIC-NOT-OWNER-PASSWORD';
  await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));await wait('input[autocomplete="one-time-code"]');assert(!document.querySelector('.ops-admin-bar'));assert.equal(password,1);assert.equal(oldEmail.isConnected,false);assert.notEqual(oldEmail,document.querySelector('input[autocomplete="one-time-code"]'));
  assert(!JSON.stringify(window.localStorage).includes('SYNTHETIC-NOT-OWNER-PASSWORD'));
  await act(async()=>root.unmount());await mount();await wait('input[autocomplete="one-time-code"]');assert.equal(password,1);
  await act(async()=>client.auth.setSession({access_token:jwt('aal2'),refresh_token:'synthetic-refresh'}));await wait('.ops-admin-bar');
  revoked=true;const before=privateReads;await act(async()=>root.unmount());await mount();await wait('#owner-login');assert.equal(privateReads,before);assert(!document.querySelector('.ops-admin-bar'));assert(!warnings.some(x=>/uncontrolled|controlled input/.test(x)),warnings.join('\n'));
 }catch(e){console.error('SYNTHETIC_UI_FAILURE',e.message,document.querySelector('.ops-main')?.textContent||document.body.textContent);throw e;}finally{
  await act(async()=>root?.unmount());await client?.auth.stopAutoRefresh();client?.auth.broadcastChannel?.close();await server.close();browser.window.close();console.error=priorConsoleError;globalThis.fetch=priorFetch;globalThis.IS_REACT_ACT_ENVIRONMENT=priorAct;
  for(const [name,value]of Object.entries(saved)){if(value)Object.defineProperty(globalThis,name,value);else delete globalThis[name];}
 }
});
