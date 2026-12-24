# How to explain Twiggy Genie in the walkthrough

Use a fresh demo account in [the live app](https://twiggy-genie-production-53b1cfae.up.railway.app). The store simulates checkout. The live service uses MiniLM and FLAN-T5 Small on the server CPU. The optional cloud model path is separate. Explain the parts you personally checked and where Codex helped.

## A 90-second opening demo

1. Ask **What are the white steamed rounds served in lentil broth?** Expand **AI details**. Explain why the assistant offers idli sambar and waits for a selection. Pick the suggestion to check the catalogue.
2. Try **Find dosa under ₹500 without peanuts** in Bengaluru. Ask **Which one is easiest on my wallet?** Pick **option 1**. Check the amount and show the preview. Say **yes?** and show that no order was placed. Ask for a fresh **Review** and confirm only after checking the current total.
3. Open **Eval → Activity**. Expand a turn and point to model latency and MCP calls. Open **Experiments** and distinguish the supplied tasks from development tests.
4. After a minute, show the delivered simulation. Ask **Recommend for me**. Explain how a fresh search enforces current restrictions before ranking eligible dishes.

## Eight engineering decisions

### 1. Interpret an unfamiliar description

Follow [src/agent/agent.ts](../src/agent/agent.ts) → [src/agent/understanding.ts](../src/agent/understanding.ts) → [src/agent/focus.ts](../src/agent/focus.ts). Parsing keeps quantity, diet, exclusions, price and delivery time separate from a food description. Regional vocabulary expands terms for retrieval. MiniLM embeds the description and compares it with known dish names and short descriptions using cosine similarity. FLAN-T5 receives four labels in alphabetical order with short descriptions. Code decodes a letter or an exact label into a candidate. It discards everything else. The model has no authority to place an order.

If asked whether this is autonomous tool calling, explain that the chat orchestrator decides which authenticated MCP tool to use. Models help interpret and rank. The optional remote extractor validates a typed plan with Zod. The deployed path uses local inference and explicit rules.

### 2. Evaluate beyond the supplied examples

The [frozen scenarios](https://github.com/mahajansahil026/twiggy-genie/commit/05ad01e80dd8db703adab9fc95270e82e572ad05) use 48 descriptions and 192 template variations across the six cities. [The harness](../tests/blind-eval.ts) creates fresh accounts and checks persisted carts and receipts. For descriptions, the expected dish may appear in a clarification with no cart changes. A description pass does not imply checkout.

| Local run | Descriptions | All cases |
|---|---:|---:|
| [Original interpreter](../reports/research/blind-before.json) | 19/48 | 205/240 |
| [First revision](../reports/research/blind-first.json) | 37/48 | 229/240 |
| [After reviewing misses](../reports/research/blind-after.json) | 48/48 | 240/240 |

These cases are synthetic and became development data during tuning. The supplied [40 tasks](../reports/railway/results.json) are reported independently. For five missing catalogue combinations, [the verification script](../tests/feasibility.ts) checks both CSV and JSON and tests positive controls in other locations. Never count an alternative as an exact order.

### 3. Diagnose a turn

[src/traces.ts](../src/traces.ts) measures model and tool spans and the request outcome. [web/SessionReport.tsx](../web/SessionReport.tsx) displays the most recent 25 turns within one hour. The p95 value is the nearest-rank 95th percentile of server processing time. Session data disappears on logout, clear, eviction or restart. It omits messages, credentials and order IDs. A request for a different account cannot access another session’s traces.

### 4. Explain a recommendation

[src/commerce/commerce.ts](../src/commerce/commerce.ts) loads the last ten delivered personal orders only when asked. It excludes cancelled, group and split receipts. [src/commerce/taste.ts](../src/commerce/taste.ts) rewards a repeat dish, similar cuisine and matching spice, giving more weight to recent receipts. The best eligible match for each dish appears before duplicate sizes or venues. Explicit sort and current restrictions win. A new user gets a general ranking. [The lifecycle test](../tests/lifecycle.mjs) checks a guest, a host and a personal history against a new spending limit.

### 5. Recover from model failure

Run `npm run test:resilience` with local model files installed. It injects an outage in an isolated process with an in-memory database, then restores the encoder, then the decoder. On failure, the request keeps its original text and keyword ranking runs over eligible dishes. The test checks refusal of an unknown allergen, review, explicit confirmation, receipt integrity, session separation and recovery. In production the injection flag is absent. Missing model files require installation and a restart.

### 6. Compare competing models

Run `npm run compare:models`. [The harness](../tests/model-compare.ts) compares two separately loaded quantized decoders using the same 48 descriptions and the same four labels per case. MiniLM's first choice was correct 47 times. [Small](../reports/research/comparison-small.json) picked the intended label 12 times and [Base](../reports/research/comparison-base.json) 18 times. Invalid outputs count as misses. The combined options included the target in all 48 cases with either decoder. The larger decoder took longer and used more peak process memory, so deployment keeps Small. This is a narrow comparison on the same development set. It gives no evidence that adding a decoder improves the top choice over MiniLM alone.

### 7. Measure simultaneous orders

`npm run test:load` starts waves of two, four and eight fresh sessions. Each finds a dosa, selects an option, verifies the preview, explicitly approves and matches the receipt to its own basket. The harness also checks distinct order IDs and account budgets. Model warm-up and signup are excluded. Client p95 includes each chat turn and a state read. Explain why a successful small burst gives no guarantee of sustained capacity. [Local results](../reports/research/load-local.json) include counts of fallback turns.

The [Railway run](../reports/research/load-railway.json) used [this application revision](https://github.com/mahajansahil026/twiggy-genie/commit/7f594bd323994b686d41000ca9e29092dc6de85a). Each wave ran once. A fallback turn means that at least one model was busy or unavailable and the remaining path handled the request.

| Concurrent users | Completed | Median turn | p95 turn | Fallback turns |
|---:|---:|---:|---:|---:|
| 2 | 2/2 | 335 ms | 758 ms | 0/6 |
| 4 | 4/4 | 413 ms | 546 ms | 0/12 |
| 8 | 8/8 | 453 ms | 667 ms | 4/24 |

### 8. Know when to ask

A high similarity score with a clear gap can support a single suggestion. A small gap can produce two choices. Very weak evidence leads to a question. Try **milk dumplings soaked in syrup**. The initial version confidently selected rasmalai. Giving gulab jamun a more informative description brought both scores close. A decoder vote was still hiding the second possibility, so very close results now keep both options. This bug and fix are a useful walkthrough example. Similarity is a ranking signal, never a calibrated probability.

## A failure caught on Railway

The [first hosted challenge run](../reports/research/challenges-initial.json) passed 74/76. For **Dessert 150 se kam**, the server knew the cap was ₹149, yet the semantic matcher treated the price terms as part of a dessert description. For **Kuch veg tree nuts nahi**, the excluded ingredient prompted an irrelevant dish question. Both requests stalled before selection. The fix separates retrieval hints from the full text used by the filter parser. [Six regression checks](../tests/resilience.ts) verify that these variations skip dish guessing and return eligible listings. The [challenge script](../tests/challenges.ts) also checks follow-up selection and basket state.

## The checkout question judges often ask

Open [src/commerce/commerce.ts](../src/commerce/commerce.ts) and show `preview_order` and `place_order`. A preview issues a short-lived confirmation ID. The server checks the account, current basket, expiry and confirmation state during the transaction. Edits invalidate approval. Above ₹2,000 the user must approve again. An external MCP client must show the preview and collect the human response. The server can verify possession and freshness of the ID. It cannot observe a human speaking to a third-party client.

## A practical rehearsal

Spend two minutes on the demo, four on the tool boundary and data model, three on model selection and ambiguity, three on failures and measurements, then two on trade-offs and the [AI usage log](../AI_USAGE.md). Leave time for questions. A useful next experiment would collect new human-written requests after freezing this version and test whether users choose the first suggestion or need a follow-up.
