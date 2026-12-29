import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerClient,OWNER_AUTH_OPTIONS,createOwnerSessionController} from '../src/operations/owner-session.mjs';
import {readFile} from 'node:fs/promises';
const tick=()=>new Promise(r=>setTimeout(r,5));
function fixture(){
 let callback,session={access_token:'synthetic-token'},userError=null,identity={id:'owner',mfa:true},aal='aal2',loads=0,unsubscribed=0,signouts=0,checks=0;
 const states=[];
 const client={auth:{
  getSession:async()=>({data:{session},error:null}),
  getUser:async()=>({data:{user:{id:'owner'}},error:userError}),
  mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:aal},error:null})},
  onAuthStateChange(fn){callback=fn;fn('INITIAL_SESSION',session);return {data:{subscription:{unsubscribe(){unsubscribed++;}}}};},
  async signOut(){signouts++;session=null;callback('SIGNED_OUT',null);return {error:null};},
 }};
 const options={client,checkIdentity:async()=>{checks++;return identity;},loadPrivate:async()=>{loads++;return {private:'synthetic'};},onState:s=>states.push(s)};
 const controller=createOwnerSessionController(options);
 return {client,states,controller,options,event:e=>callback(e,session),setSession:s=>session=s,setError:e=>userError=e,setIdentity:i=>identity=i,setAAL:a=>aal=a,stats:()=>({loads,unsubscribed,signouts,checks})};
}
test('Owner client persistence and SDK refresh are singleton across remounts',()=>{
 let created=0,received;
 const factory=(url,key,options)=>{created++;received=options;return {url,key};};
 assert.equal(ownerClient(factory,'synthetic-url','synthetic-key'),ownerClient(factory,'synthetic-url','synthetic-key'));
 assert.equal(created,1);assert.deepEqual(received.auth,OWNER_AUTH_OPTIONS);assert.equal(received.auth.persistSession,true);assert.equal(received.auth.autoRefreshToken,true);
});
test('Restore checks actual user, Owner identity and AAL2 before loading private data',async()=>{
 const f=fixture();f.controller.start();await tick();
 assert.equal(f.states.at(-1).stage,'ready');assert.equal(f.stats().loads,1);
 f.event('TOKEN_REFRESHED');f.event('SIGNED_IN');await tick();
 assert.equal(f.stats().loads,1);assert.equal(f.states.at(-1).stage,'ready');
 f.controller.stop();assert.equal(f.stats().unsubscribed,1);assert.equal(f.stats().signouts,0);
});
test('AAL1 or backend MFA false cannot open Admin even with cached session',async()=>{
 for(const backendMfa of [true,false]){
  const f=fixture();f.setAAL(backendMfa?'aal1':'aal2');f.setIdentity({id:'owner',mfa:backendMfa});
  f.controller.start();await tick();assert.equal(f.states.at(-1).stage,'mfa');assert.equal(f.stats().loads,0);f.controller.stop();
 }
});
test('No session leads to login without data or logout side effects',async()=>{
 const f=fixture();f.setSession(null);f.controller.start();await tick();assert.equal(f.states.at(-1).stage,'login');assert.equal(f.stats().loads,0);assert.equal(f.stats().signouts,0);f.controller.stop();
});
test('Transient network failure hides private data and preserves session for explicit recheck',async()=>{
 const f=fixture();f.controller.start();await tick();
 f.setError(Object.assign(new Error('network'),{name:'AuthRetryableFetchError',status:503}));f.controller.check();await tick();
 assert.equal(f.states.at(-1).stage,'retry');assert.equal(f.states.at(-1).clear,true);assert.equal(f.stats().signouts,0);
 f.setError(null);f.controller.check();await tick();assert.equal(f.states.at(-1).stage,'ready');f.controller.stop();
});
test('Revoked provider session and non-Owner identity never grant access',async()=>{
 for(const type of ['revoked','nonowner']){
  const f=fixture();if(type==='revoked')f.setError(Object.assign(new Error('revoked'),{status:401}));else f.setIdentity({id:'different-user',mfa:true});
  f.controller.start();await tick();assert.equal(f.states.at(-1).stage,'login');assert.equal(f.stats().loads,0);assert.equal(f.stats().signouts,1);f.controller.stop();
 }
});
test('SDK events never await reentrant auth calls; event storm coalesces one deferred validation',async()=>{
 const f=fixture();let inside=false,original=f.client.auth.getSession;
 f.client.auth.getSession=async()=>{assert.equal(inside,false);return original();};
 f.controller.start();inside=true;for(let i=0;i<20;i++)f.event('TOKEN_REFRESHED');inside=false;
 await tick();assert.equal(f.stats().checks,1);f.controller.stop();
});
test('SIGNED_OUT and explicit logout invalidate in-flight private loads',async()=>{
 for(const action of ['SIGNED_OUT','forget']){
  const f=fixture();let finish;
  f.options.loadPrivate=()=>new Promise(r=>finish=r);
  const c=createOwnerSessionController(f.options);c.start();await tick();
  if(action==='forget')c.forget();else f.event(action);
  finish({private:'late'});await tick();assert.equal(f.states.at(-1).stage,'login');assert(!f.states.some(s=>s.stage==='ready'));c.stop();
 }
});
test('React cleanup cancels late results without signing out SDK session',async()=>{
 const f=fixture();let finish;f.options.checkIdentity=()=>new Promise(r=>finish=r);
 const c=createOwnerSessionController(f.options);c.start();await tick();c.stop();const count=f.states.length;
 finish({id:'owner',mfa:true});await tick();assert.equal(f.states.length,count);assert.equal(f.stats().signouts,0);
});
test('Login form uses stable POST identity and browser password semantics without custom password storage',async()=>{
 const s=await readFile('src/operations/Admin.jsx','utf8');
 assert.match(s,/<form id="owner-login" name="owner-login" method="post"/);
 assert.match(s,/id="owner-email" name="email" type="email" autoComplete="username"/);
 assert.match(s,/id="owner-password" name="password" type="password" autoComplete="current-password"/);
 assert(!s.includes('persistSession:false'));assert(!s.includes('navigator.credentials'));assert(!s.includes('localStorage'));
});

test('Repeated SIGNED_IN while awaiting MFA preserves the existing challenge UI',async()=>{
 const f=fixture();f.setAAL('aal1');f.controller.start();await tick();
 assert.equal(f.states.at(-1).stage,'mfa');assert.equal(f.states.at(-1).clear,true);
 f.event('SIGNED_IN');await tick();assert.equal(f.states.at(-1).stage,'mfa');assert.equal(f.states.at(-1).clear,undefined);assert.equal(f.stats().loads,0);f.controller.stop();
});
test('A timed-out identity check requests revalidation without revoking a valid session',async()=>{
 const f=fixture();f.options.checkIdentity=async()=>{throw new DOMException('timeout','TimeoutError');};
 const c=createOwnerSessionController(f.options);c.start();await tick();assert.equal(f.states.at(-1).stage,'retry');assert.equal(f.stats().signouts,0);c.stop();
});
