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

- `impact_status`: `current`, `conditional`, or `monitor`.
- `impact_condition`: a short prerequisite clause, null for current impact.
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

Historical `nyra-discovery-0.2` and older results are not revalidated, migrated or
rewritten. Missing openings are explicitly disclosed; the UI never synthesizes
them during preview. Existing 0.2 zero-to-three status semantics are preserved.
Authentication, selection/write routes, accounting, reservations, uncertain-cost
handling and publication modules are unchanged.

## Non-billable verification

Commands on the tested source tree:

```sh
node --test test/nyra-reader-impact.test.mjs test/nyra-editorial-discovery.test.mjs test/nyra-proposals.test.mjs test/nyra-topic-results-ui.test.mjs test/nyra-workspace.test.mjs test/nyra-workflow.test.mjs test/nyra-image-search.test.mjs
npm test
npm run build
```

- Focused suite: **97/97 PASS**.
- Full local suite: **1005 tests, 999 PASS, 6 SKIPPED, 0 FAIL**. Native tests that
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

Source provenance and structural/declared editorial checks are enforced. The
truth of a practical consequence, sentence quality, and the correctness of a
model's editorial self-assessment still require editorial judgment. No keyword
score or syntactic test is represented as proof of that judgment. Condition
matching normalizes wording/punctuation inside the reader field; it does not
prove the truth of a prerequisite or linguistic sentence quality.

No live paid discovery was authorized or performed. Actual editorial output
under the new policy can be evaluated only after independent acceptance, a
separate Owner deployment authorization and separate financial authorization.

Backend and frontend both change. Any later authorized release must deploy and
read back `nyra-api` before activating the new frontend. This PR itself remains
draft, unmerged and undeployed pending independent review.
