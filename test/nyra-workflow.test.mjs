import test from 'node:test';
import assert from 'node:assert/strict';
import { runEditorialWorkflow, callAdmittedStep } from '../src/operations/nyra-workflow.mjs';

const assignment = { topic: 'judgment', direction: 'original angle', language: 'gr', format: 'signal' };
const research = { ticket: 'signed-1', assignment, evidence_ready: true };
const draft = n => ({ run: { id: 'draft-' + n }, article: { title: 'Article ' + n, status: 'needs_revision' } });
const review = (passed, needsResearch = false) => ({ passed, needs_research: needsResearch, issues: passed ? [] : ['Explain the finding plainly.'], revision_instructions: passed ? '' : 'Simplify paragraph 3.', research_questions: needsResearch ? 'Check the correction.' : '' });
function fake(outputs) {
  const requests = [], versions = [], phases = [], researches = [];
  return { requests, versions, phases, researches, options: {
    research, onDraft: d => versions.push(d), onPhase: p => phases.push(p), onResearch: r => researches.push(r),
    call: async (path, payload) => { requests.push({ path, payload }); const result = outputs.shift(); if (result instanceof Error) throw result; assert.ok(result, 'unexpected extra call'); return result; },
  } };
}
test('passing initial draft stops after review and still requires Elias', async () => {
  const s = fake([draft(1), review(true)]), d = await runEditorialWorkflow(s.options);
  assert.deepEqual(s.requests.map(x => x.path), ['/draft', '/review']);
  assert.equal(d.article.status, 'pending_review'); assert.equal(d.repair_cycles, 0);
  assert.equal(s.versions[0].automatic_review, null); assert.equal(s.versions[0].article.status, 'needs_revision');
});
test('editorial findings trigger revision; two repair cycles are a hard workflow bound', async () => {
  const s = fake([draft(1), review(false), draft(2), review(false), draft(3), review(false)]);
  const d = await runEditorialWorkflow({ ...s.options, revisionNote: 'Keep my perspective.' });
  assert.equal(s.requests.length, 6); assert.equal(d.repair_cycles, 2);
  assert.equal(d.article.status, 'needs_revision'); assert.equal(d.review_history.length, 3);
  assert.equal(s.requests[2].payload.previous_article.title, 'Article 1');
  assert.ok(s.requests[4].payload.revision_note.includes('Keep my perspective.'));
});
test('evidence gaps trigger fresh research with original assignment and then a new sourced draft', async () => {
  const fresh = { ...research, ticket: 'signed-2' };
  const s = fake([draft(1), review(false, true), fresh, draft(2), review(true)]);
  const d = await runEditorialWorkflow(s.options);
  assert.deepEqual(s.requests.map(x => x.path), ['/draft', '/review', '/research', '/draft', '/review']);
  assert.deepEqual(s.requests[2].payload.topic, assignment.topic);
  assert.ok(s.requests[2].payload.research_focus.includes('Check the correction.'));
  assert.equal(s.requests[3].payload.ticket, 'signed-2'); assert.equal(s.requests[3].payload.previous_article, undefined);
  assert.equal(d.research.ticket, 'signed-2'); assert.equal(d.repair_cycles, 1);
});
test('review timeout preserves writing, remains incomplete, and never starts a paid retry', async () => {
  const s = fake([draft(1), new Error('PROVIDER_TIMEOUT')]);
  await assert.rejects(runEditorialWorkflow(s.options), /PROVIDER_TIMEOUT/);
  assert.equal(s.requests.length, 2); assert.equal(s.versions.length, 1);
  assert.equal(s.versions[0].article.status, 'needs_revision'); assert.equal(s.versions[0].automatic_review, null);
});
test('two research repairs stop with unresolved findings, without a third research request', async () => {
  const s = fake([draft(1), review(false, true), research, draft(2), review(false, true), research, draft(3), review(false, true)]);
  const d = await runEditorialWorkflow(s.options);
  assert.equal(s.requests.filter(x => x.path === '/research').length, 2);
  assert.equal(d.article.status, 'needs_revision'); assert.equal(d.automatic_review.needs_research, true);
});
test('source content is captured before writing without another model call', async () => {
  const capture = { ticket: 'with-receipts', source_records: [], evidence_ready: true };
  const s = fake([capture, draft(1), review(true)]);
  const d = await runEditorialWorkflow({ ...s.options, research: { ...research, evidence_ready: false } });
  assert.deepEqual(s.requests.map(x => x.path), ['/evidence', '/draft', '/review']);
  assert.equal(s.requests[1].payload.ticket, 'with-receipts');
  assert.equal(d.research.evidence_ready, true);
});
test('fresh research keeps signed evidence and prioritizes exact research questions', async () => {
  const detailed = { ...review(false, true), issues: ['x'.repeat(5000)], research_questions: 'Retrieve Plato 21d.' };
  const fresh = { ...research, ticket: 'new-research', evidence_ready: false };
  const s = fake([draft(1), detailed, fresh, { ticket: 'new-receipts', evidence_ready: true, source_records: [] }, draft(2), review(true)]);
  await runEditorialWorkflow(s.options);
  const request = s.requests.find(x => x.path === '/research');
  assert.ok(request.payload.research_focus.startsWith('Retrieve Plato 21d.'));
  assert.equal(request.payload.previous_ticket, research.ticket);
  assert.equal(s.requests.filter(x => x.path === '/evidence').length, 1);
});
const cooldown = (extra={}) => Object.assign(new Error('WORKER_COOLDOWN_REQUIRED'), {admission:{retry_after_seconds:80,operation_started:false,cost_reserved:false,seq:7,...extra}});
test('only explicit unstarted and unreserved admission can wait and repeat the same sequence',async()=>{
 const calls=[],waits=[],visible=[];let n=0;
 const result=await callAdmittedStep({work:{id:'saved',seq:7},call:async(path,payload)=>{calls.push({path,payload});if(n++===0)throw cooldown();return {seq:8};},wait:async ms=>waits.push(ms),onWait:s=>visible.push(s)});
 assert.deepEqual(result,{seq:8});assert.deepEqual(calls.map(c=>c.payload.seq),[7,7]);assert.deepEqual(waits,[80000]);assert.deepEqual(visible,[80,0]);
});
test('started, uncertain, malformed, stale and provider errors never enter an automatic retry',async()=>{
 for(const failure of [new Error('PROVIDER_TIMEOUT'),new Error('INTERRUPTED_COST_UNKNOWN'),new Error('WORKER_COOLDOWN_REQUIRED'),cooldown({operation_started:true}),cooldown({cost_reserved:true}),cooldown({seq:8}),cooldown({retry_after_seconds:156}),cooldown({retry_after_seconds:1.5})]){
  let calls=0,waits=0;
  await assert.rejects(callAdmittedStep({work:{id:'saved',seq:7},call:async()=>{calls++;throw failure;},wait:async()=>waits++}),e=>e===failure);
  assert.equal(calls,1);assert.equal(waits,0);
 }
});
test('admission waits are bounded and a requested pause prevents provider re-entry',async()=>{
 let calls=0,stopped=false;
 assert.equal(await callAdmittedStep({work:{id:'saved',seq:7},call:async()=>{calls++;throw cooldown();},wait:async()=>{stopped=true;},stopped:()=>stopped}),null);
 assert.equal(calls,1);
 calls=0;let waits=0;
 await assert.rejects(callAdmittedStep({work:{id:'saved',seq:7},call:async()=>{calls++;throw cooldown();},wait:async()=>waits++}),/WORKER_COOLDOWN_REQUIRED/);
 assert.equal(calls,3);assert.equal(waits,2);
});
