# Nyra Lab — Reader impact and pre-selection previews

Status: implementation for independent review. Keep the PR in draft. No merge,
production deployment, paid search, article work or publication is authorized by
this change request.

## Behavior

Discovery policy `nyra-discovery-0.3` asks of every retained development: **What
changes for the person reading this?** Prioritize documented effects already
applying to readers, across the existing editorial sectors. Institutional or
industry importance alone does not qualify a topic. Such candidates remain
outside the selectable shortlist until practical relevance can be documented;
this change does not add a persisted watchlist or another research cycle.

The existing single Responses call now supplies:

- `impact_status`: `current`, `scheduled`, `conditional`, or `monitor`.
- `impact_condition`: a short prerequisite clause, null for current or scheduled impact.
- `reader_claim`: subject, specific change, affected audience, effective time,
  linked source URL and one complete returned source assertion supporting all four.
- `reader_importance`: one sentence identifying who, what changes and when,
  including the prerequisite in the same sentence for conditional impact.
- `proposed_opening`: one or two source-grounded introductory sentences for the
  preview. It is not a new article or an independent drafting stage.

Three explicit editorial assessments (`reader_consequence`, `reader_timing_clear`,
`opening_grounded`) supplement all the pre-existing newsworthiness and headline
checks. A monitor-only candidate cannot enter the shortlist or be recommended.
Conditional impact needs a nonempty prerequisite also present in the reader
sentence; a current effect cannot carry an unresolved prerequisite. Validation
records only fixed field paths/codes, preserving the existing source provenance
gate. The retained set remains zero to three, without quota padding. A single
comparative sentence explains the first-choice recommendation.

## Preview

Each card retains its headline and existing source-bound image behavior. Its
preview starts expanded and can be closed and reopened locally. Before the
explicit selection button it shows:

1. What the development means for the reader, with the timing/conditional label.
2. The proposed opening.
3. What happened and why now, separate event/publication dates, and source links.

The headline is the card heading. Optional editorial detail is available in a
secondary disclosure, so it does not obscure the four requested preview items.
Closing the preview hides its selection button too. Opening/closing never calls
the API. Reopening a saved shortlist uses the existing GET flow; images retain
the existing read-only GET route. No additional generation or enrichment call
was introduced.

Historical results are never migrated or rewritten. All selectable proposals,
including older policy versions, now pass the same shared source-binding guard.
A legacy record without sufficient bindings remains visible as read-only history,
without recommendation or selection. Missing openings are explicitly disclosed;
the UI never synthesizes them. The server independently rechecks eligibility
before any article row is created. Authentication, accounting, reservations,
uncertain-cost handling and publication modules are unchanged.

## Numeric relations, conditional dates and the full visible summary — 1 January 2027

Successor to source `ff7d978e592399262ec0f78d78dfd7021e0ab65e`.
`nyra-reader-eligibility-0.4` additionally validates quantities as source-local
relations: metric (including qualifiers such as electricity/water bill), exact
value, unit/currency, delta versus level/baseline, direction, rate denominator,
comparison basis and exact/approximate/minimum/maximum operator. It does not
accept a number just because its digits occur elsewhere in the source. Bare
numeric consequences cannot silently lose their unit; bound entity/version
labels and ISO dates remain separate from quantities.

The shared `claim-quantities.mjs` parser retains meaningful numeric notation.
Supported decimal comma/trailing-zero forms and currency/rate spelling variants
can match without arithmetic or guessed unit conversions. Percentage points
are distinct from percent, currencies and physical units remain distinct, and
starting/ending amounts cannot swap roles. Different measures cannot exchange
their quantities, including measures sharing the same base noun but different
qualifiers. Missing/ambiguous metric, unit or numeric format fails closed.
Quote matching retains meaningful percent/currency/sign/decimal notation rather
than using punctuation-stripped equality; decimal points no longer split an
assertion into unrelated sentences.

A source date subject to approval/another prerequisite cannot be relabelled
`scheduled`. A linked assertion about the SAME subject/change also vetoes a
scheduled label when it states the prerequisite in another sentence; an
unrelated measure's approval cannot donate or remove the primary date status. Where a conditional ISO date appears in a card sentence, its actual
prerequisite must govern that sentence; generic "could" is insufficient. A
source-backed definite future start date remains eligible as scheduled.

`why_now` now passes the same fact, direction, audience, numeric, date and
prerequisite checks as the other visible summary fields. Every sentence is
checked. It need not mechanically repeat the subject label, and a purely
editorial rationale can remain neutral, but such wording cannot exempt a number,
date, affected group or concrete promise from validation. A contradiction only
in Why now, or in a later sentence, excludes the whole card. The same guard runs
in assessment, UI/recommendation and the server before article insertion for
all stored versions. No historical data is rewritten.

Synthetic tests reuse source observations and cover multiple numbers/metrics,
currency and physical-unit substitution, rate/basis changes, baseline reversal,
percentage points, decimal forms, conditional/definite dates and Why-now-only
contradictions. They verify UI exclusion and direct server rejection, plus
positive paraphrases, without a real provider call or drafting. The isolated
Edge packaging list and closure regression include the new pure shared module.
Source provenance, authorization, accounting and no-paid-retry boundaries remain.

Limits: this is a bounded conservative relation parser, not universal natural
language entailment. Unfamiliar units/metric wording, ambiguous separators or
complex clause scope may remain unselectable. It neither calculates missing
numbers nor converts units/currencies or invents absent source facts. Source
snippets remain snippets, not complete page captures. Independent editorial
re-review is required; no live editorial acceptance is claimed. Final results
and the new exact commit are recorded in the PR Conversation. Earlier dated
sections/counts below remain historical.

## Independent card-field correction — 1 January 2027

Successor to source `15989e016e8c1d68ed7a3e674caacd2725eef310`.
The parent did not independently verify each card field's practical effect and
audience. A correct reader sentence and positive model flags could therefore
cover an opposite headline, a substituted audience in the opening, or an
unconditionally promised pending change in the summary.

`nyra-reader-eligibility-0.3` adds separate checks for `title`, optional
`alternative_title`, `proposed_opening` and `what_happened`. Each field is bound
to the same actual source assertion, never another measure's observation.
Direction-preserving GR/EN concept equivalences admit supported paraphrases and
subject wording/order changes without requiring verbatim copied card text.
Opposite effects, changed audience groups or lost audience qualifiers, negated
consequences, unsupported fact/time words and incompatible present access fail
closed with fixed field/code diagnostics. The real prerequisite or genuine
uncertainty must govern EACH future assertion; a conditional sentence cannot
cover an unconditional promise in the following sentence. Bare "will" is
insufficient for a still-pending effect.

The existing shared function already protects assessment, UI/recommendation
and direct server selection before article insertion; this successor strengthens
that function without a second checker, client-only bypass or model self-approval.
The existing single Responses request receives corresponding editorial guidance.
No API cycle, new search, retries, accounting change or historical-row rewrite
is added. Saved records that fail the new checks remain read-only history.

New multi-sector synthetic fixtures hold the original source and correct reader
sentence fixed while mutating only title/opening/summary. Tests cover each failure
with the bad item recommended, UI exclusion, direct server rejection before any
article row, and positive GR/EN paraphrases. Positive server controls create only
local synthetic research-stage rows with no draft or provider step. Some older
generic test cards appended unrelated invented statements to a correct source
sentence; these fixtures now express only the SAME existing source facts, using
different valid formulations. Their source observations were not expanded to
justify invented text. The XSS test also confirms ungrounded markup cannot make
a card selectable, while retaining the safe normal-card display check.

Limits: this is a conservative claim-local vocabulary/polarity/modality protocol,
not universal natural-language entailment. Its explicit paraphrase equivalents
are bounded; unfamiliar otherwise-valid wording may remain unselectable. Complex
scope, reference and synonym interpretation still require independent editorial
review. Passing synthetic checks does not claim live editorial acceptance.
The new tested commit, actual local/CI results and evidence are recorded in the PR
Conversation. The earlier dated sections and counts below remain historical.

## General claim-binding correction — 31 December 2026

The second audit findings were reproduced at `0936dd9f3a7b78f2d1f22dd78edc6d60b917dfa2`:
a parking charge's operative status wrongly qualified a bus-fare discussion, and
an already-open applications headline survived a future prerequisite. This
successor replaces whole-snippet qualification with `nyra-reader-eligibility-0.2`.

One complete source assertion from the existing returned search observations
must bind subject, specific change, audience and effective time together. The
quote must match a complete assertion, not a cherry-picked substring. Separate
sentences and coordinated measures cannot pool their status. Unrelated measures
neither qualify nor disqualify a claim. Conflicting linked evidence about the
same subject/change vetoes it. Missing or incomplete binding fails closed.

The four main card fields must identify the same subject. The reader sentence
must carry the bound change, audience and time; future fields must retain future
or conditional framing. Already-open, unconditional or contradictory promises,
unsupported dates and broadened audiences are rejected. A conditional prerequisite
must lead and govern the reader consequence. A separate `scheduled` status permits
a documented future effective date without inventing an approval requirement.
The same function runs in assessment, UI/recommendation and server selection for
all stored policy versions; original indices, histories and charges are preserved.

Tests cover both exact findings with the bad item recommended, UI and direct
server exclusion, health/energy/work/education/privacy, varied wording, same-source
and cross-source conflicts, positive current/scheduled/conditional controls,
legacy proposals, and unchanged mock usage with one bounded provider request.
No live provider request or real article work is performed by these tests.

This is a deliberately conservative structural GR/EN evidence protocol, not a
general semantic entailment engine. It relies on short source-matching phrases,
limited inflection normalization and bounded status/contradiction checks. It may
reject valid paraphrases, compound or multilingual evidence; snippets do not prove
that omitted page text is consistent. It does not settle every possible natural
language contradiction. Independent editorial review remains necessary; no claim
of universal factual verification or live editorial acceptance is made.

## Independent-review correction — 31 December 2026

The two reported defects were reproduced at parent SHA
`29f00d39df03441ecefcc91017e225389cb8c5eb`, with all model checks true and each
problematic candidate explicitly recommended. Both were retained incorrectly.

The correction adds a conservative GR/EN evidence/contradiction gate separate
from the model's booleans. It consumes `text_result.snippet` observations from
completed `web_search_call.results` in the same existing bounded Responses call.
The request includes those already-consulted search results; it adds no search,
retrieval, model cycle or retry. A source URL/title, model JSON or an opened-page
action without readable returned evidence cannot establish a practical effect.
Missing, over-limit or ambiguous observations leave the topic unselectable.
Search snippets are explicitly not represented as full-page captures.

A discussion without an operative outcome is excluded even with positive model
flags. A prerequisite must lead a genuine conditional consequence, and no title,
opening or summary may promise already-open applications or disregard for approval
when approval/opening is required. The source observations, not the model's label,
are also checked for a still-pending effect. Safe errors contain field/code only.

The same eligibility function runs in assessment, UI display/recommendation and
the server selection boundary. UI filtering keeps original stored
indices, image bindings and recommendation mapping. Historical rows and charges
are never rewritten. Unverified saved shortlists of any policy version are read-only and cannot be
selected or recommended; historical data is not rewritten.
The existing isolated Edge packaging list includes the new shared module; its
raw and bundled dependency-closure tests pass without changing schema pins,
runtime activation, credentials or any production infrastructure.

These are bounded contradiction/operative-status checks, not a general natural
language entailment engine. They can conservatively exclude unfamiliar wording
or sparse evidence. They cannot prove all claims or resolve an omitted passage;
editorial review remains necessary. The correction does not introduce a keyword
ranking score or claim that all semantic contradictions are decidable by regex.

New synthetic acceptance fixtures cover the exact two failures, all-positive
model flags, explicitly bad recommendations, paired valid current/future effects,
contradictions elsewhere in the card, absent/failed/fabricated/truncated evidence,
UI exclusion and a direct selection request. No billable endpoint is contacted.
The previous local counts below describe the parent implementation; the new
tested SHA and current local/CI results are recorded in the PR delivery report.

API schema references:
- https://developers.openai.com/api/reference/typescript/resources/responses
- https://github.com/openai/openai-node/blob/main/src/resources/responses/responses.ts

## Non-billable verification

Commands on the tested source tree:

```sh
node --test test/nyra-claim-binding.test.mjs test/nyra-reader-eligibility.test.mjs test/nyra-reader-impact.test.mjs test/nyra-editorial-discovery.test.mjs test/nyra-proposals.test.mjs test/nyra-topic-results-ui.test.mjs test/nyra-workspace.test.mjs test/nyra-workflow.test.mjs test/nyra-image-search.test.mjs
npm test
npm run build
```

- Parent implementation focused suite: **97/97 PASS**.
- Parent full local suite: **1005 tests, 999 PASS, 6 SKIPPED, 0 FAIL**. Native tests that
  require their optional isolated runtimes are not claimed as local PASS.
- Production build: PASS. Isolation check: 115 files; no fixture/private leaks
  and no publication witness.
- UI tests cover initial expansion, close/reopen, reopening saved work via GET,
  ordered pre-selection fields, GR/EN, legacy fallback, escaped opening text,
  recommendation, and unchanged synthetic work/history/cost.
- Discovery tests cover current/conditional/monitor outcomes, safe field errors,
  retained source validation, zero to three proposals, and exactly one mocked
  bounded Responses request. No real OpenAI request was sent.
- The local fixture covers the Owner's illustrative Claude/device-privacy angle
  and a non-technology household-expense example (bus fare), plus a conditional
  education example in the test dataset. These are **synthetic**, not verified
  news reports. Fixture links are deliberately non-live example.invalid URLs.

Local visual reproduction:

```sh
npm run dev -- --host 127.0.0.1 --port 5173
# Open /test/fixtures/nyra-reader-preview.html
```

The harness renders the real `TopicProposalResults` component, blocks `fetch`,
and uses a local selection stub that never creates work. It is excluded from all
production entrypoints. A self-contained HTML copy is supplied with the private
review evidence as an alternative local reproduction artifact.

**Screenshot limitation:** actual browser captures were not obtained. The cloud
browser's local HTTP navigation timed out; its URL security policy then rejected
local-file navigation. No screenshot is fabricated or substituted with a mock
image. Rendered screenshots of the cards before selection remain an explicit
visual-review gap; DOM interaction tests and the executable fixture are provided.

## Limits and release gate

Source provenance, structural checks and conservative source-status/contradiction
checks are enforced in addition to the declared editorial checks. The truth of
all practical consequences, sentence quality, and the correctness of a model's
interpretation still require editorial judgment. No keyword score or syntactic
test is represented as proof of that judgment.

No live paid discovery was authorized or performed. Actual editorial output
under the new policy can be evaluated only after independent acceptance, a
separate Owner deployment authorization and separate financial authorization.

Backend and frontend both change. Any later authorized release must deploy and
read back `nyra-api` before activating the new frontend. This PR itself remains
draft, unmerged and undeployed pending independent review.
