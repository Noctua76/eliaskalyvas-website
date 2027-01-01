# NYRA editorial scope — draft PR #51

## Resulting behavior

Discovery policy `nyra-discovery-0.4` includes the explicit, persisted scope
version `nyra-editorial-scope-0.1`. Technology/AI is the first editorial priority;
business and professional development is second and does not require an artificial
technology connection. Social coverage must have a substantive, visible connection
to either axis. Practical impact alone does not qualify an unrelated story.

The same bounded Responses request evaluates opportunities and harmful effects,
Greek and international developments. It must not invent Greek implications of an
overseas event or confuse an announcement with current access. There are no topic,
geographic or positive/negative quotas, no keyword relevance score, and no automatic
sector ordering that overrides a stronger reader consequence.

The existing `signals_fit` editorial assessment now has this precise scope meaning.
The existing `why_significant` sentence is displayed in the main preview as
“Γιατί αξίζει την προσοχή σου” / “Why it deserves your attention”, before selection,
alongside the reader consequence, opening, full event summary, dates and sources.
The discovery form shows the hierarchy in Greek and English. No additional output
fields, provider requests, tools, database migrations or dependencies are needed.

An explicitly negative `signals_fit` verdict is excluded during proposal evaluation
and by the shared selection predicate (`nyra-reader-eligibility-0.5`) used by the UI
and server before article insertion. An invalid preferred topic is never silently
replaced with another recommendation. All prior source, per-field contradiction,
quantity, date and prerequisite checks remain in place.

## Verification scope and limits

Synthetic fixtures cover international device privacy, Greek digital exclusion,
business mentoring without a technology pretext, overseas AI hiring, conditional
professional training, and unrelated transport/health stories. Tests exercise one
mocked provider request, persistence of the scope tag and rationale, local reopening
of GR/EN previews, recommendation filtering, and direct-selection rejection without
an article row, provider request or accounting/history change.

These are deterministic integration and policy-contract checks, **not evidence of
live model editorial quality**. The model still makes the thematic judgment;
positive `signals_fit` is not proof of source truth or semantic relevance. No new
keyword classifier purports to infer a topic's scope. A live evaluation needs its
separate economic authorization after independent review and deployment approval.

Historical source labels and stored searches remain unchanged. An older positive
verdict is not retrospectively certified under the new editorial policy, and no
automatic paid reassessment or migration is performed. Earlier transport/health
fixtures remain source-binding controls, not examples endorsing the new scope.

No live OpenAI request, article writing, publication, merge or deployment is part
of this change. Independent acceptance remains pending; PR #51 stays draft.
