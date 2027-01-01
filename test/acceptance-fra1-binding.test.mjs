import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {stageLiveRuntime} from '../ops/acceptance-bootstrap/stage-live-runtime.mjs';
import {liveRoleArgs,scopedFRA1Cleanup,cleanupUnits} from '../ops/acceptance-bootstrap/fra1-launch.mjs';
import {readState} from './fixtures/protected-delivery.mjs';
import {integrationAPI} from './fixtures/protected-integration.mjs';
import {assertAcceptanceCompletion} from '../ops/acceptance-bootstrap/fra1-runtime.mjs';
import {probeIdentity} from '../ops/protected-delivery/live-probe.mjs';
import {liveRoleService} from '../ops/acceptance-bootstrap/live-role-service.mjs';
test('FRA1 role mounts contain only own private credentials and dedicated read-only runtime; no Docker socket or public ports',()=>{for(const role of ['registrar','broker']){const a=liveRoleArgs(role,1001,1001),s=a.join(' ');assert(a.includes('--read-only'));assert(!a.includes('--publish'));assert(!s.includes('docker.sock'));assert(!s.includes('/coordinator/'));assert(!s.includes('/owner/'));assert(!s.includes(role==='registrar'?'/broker/':'/registrar/'));assert.equal(s.includes('evidence-key.json'),role==='broker');assert(s.includes('/policy,dst=/run/role/policy,readonly'));}assert.throws(()=>liveRoleArgs('owner',0,0));});
test('FRA1 cleanup fails closed on an unrelated container label; expiry unit uses an absolute reviewed stop command',()=>{assert.throws(()=>scopedFRA1Cleanup(()=> 'unrelated'),/CLEANUP_SCOPE/);const u=cleanupUnits('2026-11-01T00:00:00Z');assert(u.timer.includes('Persistent=true'));assert(u.service.includes('fra1-launch.mjs --cleanup'));assert(!u.service.includes('Caddy'));});
test('Real role adapter checks exact PostgreSQL identity and cannot accept operations for the opposite role',async()=>{const policies=Object.fromEntries(['build','inspection','publication'].map(role=>[role,{...integrationAPI(role).policy,role,purpose:'identity-observation-only',subject:'urn:nyra:unapproved-subject-discovery'}]));const broker=liveRoleService({role:'broker',mode:'discovery',policies,query:async()=>({rows:[{identity:'postgres'}]}),getJSON:async()=>{},readPolicyState:privilege=>readState(policies[privilege])(),assertAdministration:async()=>{},signEvidence:async()=>{}});await assert.rejects(broker('identity',{}),/ROLE_IDENTITY/);await assert.rejects(broker('register',{privilege:'build',selector:{}}),/ROLE_OPERATION_DENIED/);});
test('Replacement public plan binds the planned bootstrap identity without host or owner authorization',async()=>{const p=JSON.parse(await readFile(new URL('../ops/protected-delivery/live-acceptance-plan.json',import.meta.url)));assert.equal(p.approved,true);const target=JSON.parse(await readFile(new URL('../ops/acceptance-bootstrap/replacement-target.planned.json',import.meta.url)));assert.equal(target.bootstrapId,'nyra-acceptance-20261102-01');assert.equal(target.authorization,false);assert.equal(target.resourceId,null);assert.equal(p.origin,target.origin+'/');assert.equal(p.publicEvidenceKeyId,'nyra-repository-evidence-nyra-acceptance-20261108-01-3ca8d876');assert.deepEqual(Object.keys(p).sort(),['approved','origin','publicEvidenceKeyId','purpose']);});

test('Dedicated staged live runtime imports without Vite, React, production dependencies, fixtures or credentials',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'nyra-live-stage-test-'));try{
  const target=join(dir,'runtime'),result=await stageLiveRuntime({source:new URL('../',import.meta.url).pathname,destination:target});assert.equal(result.credentialsCopied,false);assert.equal(result.fixturesCopied,false);
  const files=JSON.parse(await readFile(join(target,'runtime-files.json')));assert(!files.some(p=>p.startsWith('test/')||p.endsWith('build.mjs')));
  const output=execFileSync(process.execPath,['--input-type=module','-e',`await import(${JSON.stringify('file://'+target+'/ops/acceptance-bootstrap/live-role-service.mjs')});await import(${JSON.stringify('file://'+target+'/ops/acceptance-bootstrap/fra1-runtime.mjs')});console.log('PRIVATE_LIVE_GRAPH_PASS')`],{encoding:'utf8',timeout:20000});assert.match(output,/PRIVATE_LIVE_GRAPH_PASS/);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('Scoped retirement revokes all policy registrations, including lost acknowledgements; broker denies incomplete cleanup',async()=>{
 const policies=Object.fromEntries(['build','inspection','publication'].map(role=>[role,{...integrationAPI(role).policy,role,purpose:'identity-observation-only',subject:'urn:nyra:unapproved-subject-discovery'}]));let retired=0;
 const shared={mode:'discovery',policies,getJSON:async()=>{},readPolicyState:r=>readState(policies[r])(),assertAdministration:async()=>{throw Error('expired owner');}};
 const registrar=liveRoleService({...shared,role:'registrar',query:async(sql)=>{assert.match(sql,/update nyra_trust.jobs/);retired++;return {rows:[]};}});
 assert.deepEqual(await registrar('retire',{}),{retired:true});assert.equal(retired,3);
 let count=1;const broker=liveRoleService({...shared,role:'broker',query:async()=>({rows:[{count}]}),signEvidence:async r=>r});await assert.rejects(broker('retirement',{}),/RETIREMENT_INCOMPLETE/);count=0;assert.equal((await broker('retirement',{})).activeRegistrations,0);
});


test('Unconfigured execution denies before any DNS/HTTP or GitHub token acquisition',async()=>{
 const plan=JSON.parse(await readFile(new URL('../ops/protected-delivery/live-acceptance-plan.json',import.meta.url)));let requests=0;
 // A unit fixture must not inherit the hosting workflow's dispatch identity.
 await assert.rejects(probeIdentity({privilege:'build',plan,env:{},fetcher:async()=>{requests++;}}),/ACCEPTANCE_DENIED/);assert.equal(requests,0);
});
test('Public-plan denial and readiness boundary are deterministic across synthetic workflow contexts',async()=>{
 const plan=JSON.parse(await readFile(new URL('../ops/protected-delivery/live-acceptance-plan.json',import.meta.url)));
 const identity={GITHUB_REPOSITORY:'Noctua76/eliaskalyvas-website',GITHUB_REPOSITORY_ID:'1389733212',GITHUB_REPOSITORY_OWNER_ID:'217035723',GITHUB_REF:'refs/heads/main',GITHUB_REF_PROTECTED:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_RUN_ID:'123456789',GITHUB_RUN_ATTEMPT:'1'};
 for(const event of ['pull_request','push','workflow_dispatch']){
  const env={...identity,GITHUB_EVENT_NAME:event};let requests=0;
  const fetcher=async()=>{requests++;throw Error('SYNTHETIC_READINESS_BOUNDARY');};
  await assert.rejects(probeIdentity({privilege:'build',plan:{...plan,approved:false},env,fetcher}),/ACCEPTANCE_DENIED/);assert.equal(requests,0);
  await assert.rejects(probeIdentity({privilege:'build',plan,env,fetcher}),event==='workflow_dispatch'?/SYNTHETIC_READINESS_BOUNDARY/:/ACCEPTANCE_DENIED/);
  assert.equal(requests,event==='workflow_dispatch'?1:0);
 }
});
test('Cleanup propagates Docker read/removal errors and verifies fixed-name absence after removal',()=>{
 assert.throws(()=>scopedFRA1Cleanup(()=>{throw Error('daemon unavailable')}),/daemon unavailable/);
 assert.deepEqual(scopedFRA1Cleanup(()=>''),[]);
 const present=new Set(['nyra-5c-live-broker']);const execute=(file,args)=>{
  const name=args.at(-1);
  if(args[0]==='ps')return present.has(args[args.indexOf('--filter')+1].slice(6,-1))?'nyra-5c-live-broker':'';
  if(args[0]==='inspect')return 'pr20-fra1';
  if(args[0]==='rm'){present.delete(name);return name;}
  throw Error('unexpected command');
 };
 assert.deepEqual(scopedFRA1Cleanup(execute),['nyra-5c-live-broker']);
 assert.throws(()=>scopedFRA1Cleanup((f,a)=>a[0]==='inspect'?'pr20-fra1':a[0]==='ps'?'nyra-5c-live-registrar':''),/CLEANUP_REMAINS/);
});
test('Successful workflow completion cannot replace all three signed observations or provenance evidence',()=>{
 assert.throws(()=>assertAcceptanceCompletion({mode:'discovery',observedRoles:[]}),/INCOMPLETE/);
 assert.throws(()=>assertAcceptanceCompletion({mode:'discovery',observedRoles:['build','inspection']}),/INCOMPLETE/);
 assert.equal(assertAcceptanceCompletion({mode:'discovery',observedRoles:['build','inspection','publication']}),true);
 for(const patch of [{inventory:false,consumed:true},{inventory:true,consumed:false}])assert.throws(()=>assertAcceptanceCompletion({mode:'provenance',observedRoles:['build','inspection','publication'],...patch}),/INCOMPLETE/);
 assert.equal(assertAcceptanceCompletion({mode:'provenance',observedRoles:['build','inspection','publication'],inventory:true,consumed:true}),true);
});
