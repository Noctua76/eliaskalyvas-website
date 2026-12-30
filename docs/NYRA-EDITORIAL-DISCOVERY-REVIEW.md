# Editorial discovery and headline quality review

This change applies to new topic discovery only. It does not merge/deploy itself, call a live model, rewrite saved work or change the article prompt policy.

## Confirmed failure boundary

The deployed predecessor's `PROPOSAL_SCHEMA` required string fields, but allowed empty strings, arbitrary `format` strings and unbounded text. Its runtime validator required nonempty text within 2500 characters and exactly lowercase `signal` or `essay`. It recorded only `INVALID_PROPOSAL` plus the rejected title/index. The latest stored native discovery reached this first assertion for all three candidates, before date/source validation. Rejected field values were not retained, so the exact historical offending field/value cannot be recovered. An uppercase format is a reproducible synthetic example, not a claim about the lost native payload.

The new schema and runtime use matching explicit enums and bounded nonblank fields. Diagnostics persist only fixed field paths and reason codes (required/type/empty/length/enum/date/source/editorial criterion), not raw rejected values, unknown property names, rejected titles or model response bodies. This fixes both the contract mismatch and the missing diagnostic evidence; it does not invent a retrospective answer or alter historical charges.

## Editorial contract

One existing Responses request, the selected existing model, `store:false`, at most eight web-search actions and 5000 output tokens remain unchanged. The discovery-only policy is `nyra-discovery-0.2`; the article policy remains unchanged.

The prompt first assesses concrete events for public interest, consequential impact, journalistic basis and Signals fit. It prioritizes 72 hours, uses seven days normally and requires an ongoing-relevance explanation for a declared expansion to thirty days. Exact calendar/date validation remains server-enforced. The stored three-day band is calendar precision, not proof of an exact 72-hour timestamp. Recent publication is not proof of a new event.

The same request evaluates headline clarity, relevance, engagement, accuracy, natural editorial voice and support by the cited event. Main and optional alternative titles use the same criteria. No question-only rule, keyword score, popularity metric, domain allowlist or source quota is introduced. Short rationales explain the development, affected readers, significance and headline value. A model flag marked false/unknown fails closed; flags never replace actual tool/citation source provenance.

The model must open supporting pages within the same bounded tool budget and cross-check important/contested claims where necessary. Source access, factual relevance and subjective headline merit are not independently certified by schema validation or a model's self-assessment. The source URL/evidence modules are unchanged. Independent editorial review and the separately approved future live test remain necessary to evaluate real model judgment.

## Result and persistence semantics

| Result | Meaning | Next action |
| --- | --- | --- |
| complete | 1–3 qualified candidates, no rejected candidates, valid mapped recommendation | Explicit Owner selection only |
| partial | Qualified candidates remain, but rejection or absent/invalid recommendation prevents a fully prioritized result | Explain limitations; Owner may choose a retained candidate |
| empty | Explicitly reasoned zero-candidate result with no recommendation | No writing/selection action; no automatic paid retry |
| failed | No qualified candidates or invalid output | Safe diagnostics, real usage accounting and preserved history; no paid retry |

A completed search with no verified sources may support only an explicitly empty result. It must have a real completed search action and a query. Failed/no search or a populated shortlist cannot use this exception. Existing source/evidence extraction still applies to every populated shortlist.

The workspace treats valid empty results as metered successful terminal steps. Partial/failed results retain their real cost and rejection evidence. All existing budget admission, stale-sequence idempotency, Owner/AAL2 checks, unknown-charge reservations and explicit selection-to-article boundary remain. Historical results are neither requalified nor rewritten; the UI preserves the older three-candidate status interpretation for records without the new discovery policy.

## Synthetic editorial cases for independent review

These examples are fixtures, not real news and not results from an OpenAI call.

| Fixture | Editorial assessment | Expected outcome |
| --- | --- | --- |
| A dated institutional decision with a practical appeal right | Concrete event, reader consequence, supported informative title | Qualified; even one candidate may complete |
| Who can challenge an automated hiring decision? | A clear question tied to the same supported new event | Qualified; no forced headline form |
| Technology changes society in many ways | Generic thought with a recent date, no specific event | NOT_NEWSWORTHY |
| The future changes everything | Unclear headline assessment | HEADLINE_QUALITY_NOT_MET |
| AI has solved every hiring problem | Unsupported exaggeration assessment | HEADLINE_QUALITY_NOT_MET |
| An event with a fabricated citation, all editorial flags true | No actual tool/citation provenance | UNVERIFIED_CITATION |
| An older consequential event starting implementation this week | Explicit 30-day expansion and grounded ongoing relevance | Eligible; date alone does not determine recommendation |
| Zero worthwhile developments in the examined evidence | Explicit limited-search reason, no recommendation | empty, not fabricated padding |

The automated cases test enforcement of declared judgments and provenance, not a standalone language-understanding classifier. A model can still make a wrong semantic judgment despite all checks. The auditor should inspect the prompt, fixture judgments, schema/validator consistency, recommendation mapping, UI states and database-backed cost/no-replay tests.

## Verification and release boundary

Targeted tests cover field diagnostics, schema consistency, newsworthiness/headline assessments, different headline forms, 0/1/2/3 candidates, calendar expansion, source provenance, safe UI rendering, persistence/accounting, and no unauthorized article/retry. Existing historical UI and financial/auth safety tests remain.

Current API reference for strict-schema constraints: https://developers.openai.com/api/docs/guides/structured-outputs . No dependency, model, infrastructure, credential, database schema or production change is included. Merge/deployment and a charged discovery test require separate Owner approval after independent technical and editorial acceptance.
