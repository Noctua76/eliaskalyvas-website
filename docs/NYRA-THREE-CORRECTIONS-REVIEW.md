# PR #51 — three pre-selection corrections

Parent: `b00fba2ffa27bd58e09e658429740a13d8e178c1`.
Shared eligibility policy: `nyra-reader-eligibility-0.6`.

Three synthetic bad/good pairs reproduce and verify the requested corrections:

1. **Territorial application in the visible rationale.** `why_significant` was
   outside the factual relationship checks. A UK rule does not establish Greek
   applicability. A statement that the rule applies in Greece now needs an actual
   source assertion for the same subject, change, audience and timing in Greece.
   Explaining why a UK example interests Greek readers remains valid. A separate
   supporting Greek assertion also remains valid; a mere mention of Greece in a
   UK assertion is insufficient.
2. **Number and beneficiary.** Numeric tuples previously compared metric/value/
   unit/direction/basis without the beneficiary. Local recipient roles now form
   part of that comparison: a business 20% rate cannot supply a household title
   whose rate is 10%. An unsupported/ambiguous recipient fails closed; a title
   without an exact percentage remains possible. Discount is a recognized metric.
3. **Date and event.** The previous membership check accepted either date found
   in the source assertion. ISO dates now retain the event role of their clause:
   application opening/closing and benefit commencement are separate. The
   application date cannot be used as the benefit start date. Both the correct
   application date and the separate benefit date remain usable.

These checks include the visible rationale and are applied by the existing
shared predicate during assessment, mounted UI filtering and direct server
selection before article insertion. No new model cycle, lookup or migration is
introduced. Instructions request the same distinctions within the existing call.

`test/nyra-three-corrections.test.mjs` contains **exactly three new tests**, one
per finding. Each tests mocked Responses output, exclusion of the model's bad
recommendation, mounted preview/select actions, a direct server request with no
article row/provider call, and a valid control. The original source work, steps,
spend and active reservation remain unchanged in the synthetic database. No valid
selection is submitted to the server and no article writing starts.

This remains a bounded deterministic GR/EN check, not general semantic inference:
territorial templates currently recognize Greece/UK, recipient roles use the
explicit supported vocabulary, and event/date relations use ISO dates and known
application/benefit expressions. Unclear multi-date associations are rejected,
not guessed. Live model/editorial quality is not certified by mocked tests.

No live OpenAI request, new charge, article writing, merge or deployment. The PR
remains draft; independent re-review and later release approval remain pending.
