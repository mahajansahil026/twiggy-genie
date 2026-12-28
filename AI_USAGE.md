# AI usage log

## Portfolio documentation

Codex reorganized the README and verification notes, checked the recorded evaluation against a local replay and captured the price estimate using the existing browser test. No new human conversations were collected.

## Maintenance after peer review

Codex reproduced a Hinglish dairy warning on the earlier public deployment through review, wrote failing tests, and helped implement versioned allergy clarification, opt-in Railway proxy handling and the conversation scorer. The new regression utterances and scorer checks are synthetic. The blank collection form requires human labels. No results from new human speakers were collected in this pass. Codex also reorganized the source, tests, web app and documentation, updated their build paths and added the selected MIT license for original code. The new code was tested locally. The public health log check verified the edge source address type, while proxy header handling was tested with a local HTTP fixture.

## Phase 11

Codex helped exercise the release using synthetic accounts, investigate additional conversational failures, write [regression tests](tests/phase11-test.ts), verify the linked hosting services and prepare the [rehearsal](docs/PHASE11.md). It also updated the scheduled public availability checks. Phase 11 changed intent routing, quote handling and refusal recognition. The original model weights remain in use. Verify the actual runs and personally rehearse the code paths before submitting.

For the final maintenance pass, Codex reproduced four failures using separate test users and edited the budget parser, quote interpreter and portion grammar. Tests cover inclusive and strict prices, named and ambiguous lines, stale approvals, conditional consent and a tentative correction. The same model weights and catalogue remain in use. These phrases are now regression cases.

## Phase 10

Codex assisted with the benchmark, implementation, browser checks, evaluation, deployment and rehearsal notes. The agent retained FLAN-T5, MiniLM and the existing Hindi classifier. The change adds contrast examples and deterministic interpretation, validation and routing. No new foundation model training or hosted model API was used. MiniLM cannot set a budget, approve a cart or authorize an order.

The 200 synthetic cases were authored in the same development session. Forty were reserved until after initial changes. The first reserved run missed one disclosure and led to an additional regression. The fixed hosted evaluator also stopped assuming every eligible paneer dish costs ₹409. See [Phase 10](docs/PHASE10-WALKTHROUGH.md) for the original miss, setup failures, replays and limitations. Browser tests simulate speech. The builder should verify the demonstrated code paths before attesting to personal understanding.

## Phase 8

Codex helped write the fixed multilingual tests, reproduce the four failures, implement the changes, train a small Hindi classifier from public data, run local and hosted checks and prepare the release notes. Claude Desktop acted as an external MCP client in a simulated order on the pre-upgrade service. A second automated journey used the official Inspector CLI. GitHub Actions checks the production container and database separately.

The 200 generated cases were available during tuning. The Hindi model selected regularization on the development split. The score on the public test split counts abstentions as misses. Review the [walkthrough](docs/PHASE8-WALKTHROUGH.md) for the scope of each score. Models assist interpretation and ranking. Server code checks catalogue eligibility, amounts, ownership, versions and confirmation.

## Phase 9

Codex reproduced four conversational failures and assisted with the TypeScript changes, fixture design, tests, deployment and interview exercises. The four failing tests and a 500-case synthetic matrix were committed locally before the fixes. The public release combines that work. The benchmark was reused for debugging. No new human evaluation or foundation-model training was performed in Phase 9. The 50 exhaustive group checks compare all feasible small assignments against the optimizer. The browser tests exercise editable voice input with simulated events. Physical speech quality is outside that coverage.

The model can suggest a clarification, a food hint or an intent label. Application code validates fields, applies arithmetic and stores constraints. The confirmation path uses authenticated state and deterministic transactions. [Walkthrough and verification](docs/PHASE9-WALKTHROUGH.md).

## Phase 7

Codex helped reproduce four failures, split the interpreter, write adversarial conversations and build a small intent classifier, desktop adapter and client tests. The initial rules and prototype model scored 30/54 on an external intent test. That aggregate result motivated training a linear head on the separate train split. Hyperparameters were selected using development loss. The retest used the same 54 examples, so the score is a comparative measurement. No test prompts were copied into rules or prompts. The decoder and classifier cannot generate a valid approval. Review the [evidence and limitations](docs/PHASE7-WALKTHROUGH.md) before the interview.

## Consent and replacement review

Codex tested ambiguous approval language, pre-cart restrictions and named swaps in the simulator. “Yes?” originally became affirmative after punctuation normalization. A request to replace paneer with dosa could match the original ingredient. A standalone milk restriction was lost after an unrelated turn. The fixes check the original message, search the replacement phrase and save order limits in the commerce layer. [Twenty regression cases](tests/checkout-tests.ts) inspect persisted state and use an independent MCP client to test rejection. The browser suite exercises reload, approval and the replacement control. The externally supplied sample cases and grading logic were left unchanged.

## Follow-up and checkout audit

Codex reproduced a stale checkout path after a new allergy disclosure, proposed a server-side hold, implemented the UI and MCP changes, and wrote regression tests. The initial parser also misclassified a broad Jain food search as an update. The full sample run caught five regressions. The corrected branch treats general food requests as searches and has a dedicated test. The supplied evaluator and catalogue stayed unchanged.

For the walkthrough, trace one restriction from `src/agent/followup.ts` through `src/agent/agent.ts` to the locked edit and approval checks in `src/commerce/commerce.ts`. Use `tests/updates.ts` to show rejection of an old MCP confirmation and acceptance of a fresh preview after correction.

## Language and feasibility audit

Codex helped test paraphrases, implement MiniLM clarification, compare two dishes at one venue and reproduce the five incomplete requests. An initial spelling pass suggested “peanut” from “no peanuts”. The correction now excludes the restriction clause and uses a limited dish vocabulary. A test also mistook the vegetarian rejection of an egg-tagged brownie for an app defect. Separate vegetarian and eggetarian checks now verify both outcomes. The sandbox comparisons use different cities and, only for the high-value checkout, raise an incompatible profile budget. They remain separate from the 40 original outcomes.

Codex assisted with interpreting the supplied competition screenshots, auditing the dataset, planning, writing the TypeScript implementation, UI, tests, evaluation runner, CI and documentation. The entrant should personally inspect, run and explain the implementation before making the competition declaration.

| Decision | AI assistance | Check performed |
|---|---|---|
| Recommendations | Generated initial filter prototype and MiniLM ranking | Compared dish tags and checked the official example against four candidates |
| Ordering | Generated MCP handlers, account isolation and transaction logic | Ran the SDK client with separate identities, concurrent placement and invalid confirmations |
| Chat and UI | Generated patterns, optional structured OpenAI plan and React code | Ran local-mode desktop and mobile checkout and cancellation |
| Safety | Suggested stripping raw descriptions and explicit approval state | Tested closure, expiry, rejected budget edit, stale approval and double approval |
| Evaluation | Generated the scorer and inspected failures | Kept five unresolved official cases in the report |

Runtime local AI uses quantized MiniLM embeddings and, from Phase 3, FLAN-T5 Small. The hosted model path requires a separate API key and has not been exercised. The model never receives the expected evaluation output. Review notes from the entrant should be added after hands-on verification.

## Phase 2

Codex implemented filter diagnostics, constrained meal comparison, separate approvals, UI cards, the evaluation runner and tests. It executed the official set in local MiniLM mode, then three more fresh trials and an additional challenge suite. The initial suite found dish searches incorrectly matching restaurant names. Dataset inspection identified 430 spice-zero records that the original default excluded. Both changes have regression coverage. Tests use simulated accounts and the local sandbox. Hosted model and microphone behaviour were outside the measured runs.

## Phase 3

Codex implemented the production PostgreSQL fixes, model downloads, FLAN-T5 extraction, inference evidence, CI and release checks. A local PostgreSQL run caught incorrect JSON parameter typing. Testing a sweet/savoury classifier produced unreliable answers, so the implementation confines the generated phrase to an optional ranking hint. The model has no checkout authority.

The official SDK, Inspector CLI, browser automation, PostgreSQL restart checks and sample scenarios ran against real services using synthetic accounts. The demo uses server-side model inference without a paid API key. The remote OpenAI comparison remains pending. The GitHub connector published the reviewed tree as a snapshot. Original local commits were retained in local Git. The entrant should review the code and describe their own decisions before making the competition declaration.

## Hosted validation

Codex used the Neon and Railway CLIs after the account owner completed sign-in. It configured one Railway replica in Singapore, reduced model memory demand and ran the [hosted benchmarks](reports/railway) with the development tunnel off. The real models run on the Railway CPU.

## Regression review

Codex reproduced quantity, price limit, clarification and allergen handling failures using fresh simulated profiles. It edited the parser and checkout UI, added persisted-state assertions, and ran browser journeys with two tabs and an interrupted response. Exact-match scoring still counts all five unfulfilled requests as incomplete. The new checks are separate from the official sample scores.

## Phase 4

Codex implemented the responsive interface, browser speech controls, bilingual ordering vocabulary, MiniLM preference routing, group allocations and checkout locking. OpenAI image generation produced a paneer hero and a four-photo food sheet. The build decodes compressed WebP assets stored as text in the repository. Photographs are illustrative. No catalogue entries were changed. DM Sans and Fraunces are bundled with the font licenses.

Tests exercise actual FLAN-T5 and MiniLM inference, independent guest sessions, Hindi consent, refusal, and simultaneous cart updates. Browser speech events are simulated. Physical speech recognition and optional paid OpenAI interpretation need separate verification. The evaluator in the app remains a recorded baseline. No hidden competition tests were available.

## Phase 5

Codex designed new regression cases using synthetic accounts, reproduced dropped budgets and unverified exclusions, and edited the parser, MCP search filters, response streaming, live updates, tests and documentation. The 30 targeted scenarios were chosen to reproduce likely errors. They are intentionally difficult and cannot estimate error rates for ordinary traffic. Four passed on the Phase 4 baseline. All 30 passed after the changes on the local instance and on Railway.

Verification uses the official MCP Inspector, the TypeScript MCP SDK, Playwright, PGlite, GitHub Actions and the hosted Railway app with Neon. The archived 40 cases and expected outcomes remain unchanged. AI assistance also helped draft the rehearsal guide and submission wording. The entrant must personally verify their understanding and explain how they used these tools.

## Phase 6

Codex tested variations on clarifying questions, multilingual exclusions, short time units and effective order budgets. It added a typed opt-in lookup for personal favourites, a public availability check and a timed interview walkthrough. The first pass mishandled “first one” during clarification, where an ordinal chooses a search branch before the user can select a dish. The fix and the full 24-case suite passed locally, alongside browser cart checks and lifecycle tests. Results from the 40 supplied samples stay separate. No hidden tests or physical voice input were used.

## Model experiments and instrumentation

Codex helped create [240 synthetic scenarios](tests/blind-cases.ts) before changing the interpreter. The runner uses distinct accounts and checks stored state. The authors examined misses after the first runs, adjusted descriptors and ambiguity handling, and reran the same prompts. These are development cases with repeated templates. They cannot establish generalization to hidden tests. The 40 supplied tasks and their expected results were left intact.

Codex assisted with the retrieval and decoder comparison, a private timing view, recommendation scoring, outage injection in an isolated database, browser checks and bounded load tests. The earlier model prompts sometimes selected the wrong label. Near ties now remain visible for the customer to choose. A separate regression confused two milk desserts. The final test checks the ambiguity against both the existing language cases and the new scenarios. For rehearsal, use [the interview guide](docs/AI-ENGINEERING.md) and inspect the linked code before making any authorship declaration.

## Cross-phase audit

Codex compared responses with the original fixture and reproduced missed restrictions on replacement proposals, budget follow-ups, city conflicts and quantity parsing. It helped implement and test the fixes. The 29 deliberately targeted assertions passed 2/29 on the previous local build and 29/29 after the fixes. Failures include several checks for the same root cause. This is regression evidence, separate from the supplied evaluation or private judging tasks. A concurrent run reached the sign-up throttle, so the affected suites were rerun in isolation with that limit unchanged.
