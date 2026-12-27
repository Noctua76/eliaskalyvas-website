// Separate HTTP requests keep each provider operation within the Edge runtime limit.
// Provider/network failures stop immediately; only an explicit editorial finding triggers repair.
export const MAX_REPAIR_CYCLES = 2;
// Only an explicit pre-reservation admission response is safe to repeat.
// Unknown/started provider operations never enter this path.
export async function callAdmittedStep({ call, work, stopped = () => false, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), onWait = () => {} }) {
  let waits = 0, waited = 0;
  while (!stopped()) {
    try { return await call('/work/'+work.id+'/step', {seq:work.seq}); }
    catch (error) {
      const info=error.admission, seconds=info?.retry_after_seconds;
      if(error.message!=='WORKER_COOLDOWN_REQUIRED'||info?.operation_started!==false||info?.cost_reserved!==false||info?.seq!==work.seq||!Number.isInteger(seconds)||seconds<1||seconds>155||waits>=2||waited+seconds>165)throw error;
      waits++;waited+=seconds;onWait(seconds);
      try { await wait(seconds*1000); } finally { onWait(0); }
    }
  }
  return null;
}
export async function runEditorialWorkflow({ call, research, previousArticle, revisionNote = '', onPhase = () => {}, onResearch = () => {}, onDraft = () => {} }) {
  let r = research, prior = previousArticle, feedback = '';
  const history = [];
  for (let cycle = 0; cycle <= MAX_REPAIR_CYCLES; cycle++) {
    if (!r.evidence_ready) {
      onPhase('evidence');
      const captured = await call('/evidence', { ticket: r.ticket });
      r = { ...r, ...captured }; onResearch(r);
    }
    onPhase('draft');
    const d = await call('/draft', { ticket: r.ticket, ...(prior ? { previous_article: prior } : {}), revision_note: revisionNote, editorial_feedback: feedback });
    let version = { ...d, research: r, automatic_review: null, review_history: [...history], repair_cycles: cycle, article: { ...d.article, status: 'needs_revision' } };
    onDraft(version); // Preserve completed writing even if review fails or the next request times out.
    onPhase('review');
    const review = await call('/review', { ticket: r.ticket, article: d.article });
    history.push(review);
    version = { ...version, automatic_review: review, review_history: [...history], article: { ...d.article, status: review.passed ? 'pending_review' : 'needs_revision' } };
    onDraft(version);
    if (review.passed || cycle === MAX_REPAIR_CYCLES) return version;
    // Keep Elias's full instruction separate from generated repair notes on every revision.
    feedback = [review.revision_instructions, ...review.issues, review.research_questions].filter(Boolean).join('\n').slice(0, 5000);
    if (review.needs_research) {
      onPhase('research');
      r = await call('/research', { ...r.assignment, research_focus: [review.research_questions, review.revision_instructions, ...review.issues].filter(Boolean).join('\n').slice(0, 3000), previous_ticket: r.ticket });
      onResearch(r);
      // New research may have a different verified URL set. Regenerate against that set.
      prior = undefined;
    } else prior = d.article;
  }
}
