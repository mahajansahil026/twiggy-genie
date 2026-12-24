# Twiggy Genie · Phase 10 walkthrough

[Live demo](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Application revision](https://github.com/mahajansahil026/twiggy-genie/tree/f6b56cb7823b559696ca6579134ffa189937a092) · [Container and PostgreSQL checks](https://github.com/mahajansahil026/twiggy-genie/actions/runs/51591463031) · [Evaluation report](../reports/phase10/summary.json)

## A 15-minute practice session

Use a fresh demo profile with Bengaluru, vegetarian, no exclusions and a ₹1,000 budget. The demo starts at ₹500, so save the larger budget before demonstrating edits. All orders are simulated. Speak from the actual cart and tool trace. Never project a bearer token, connection string or personal address.

### Minutes 0–2 · Trace one order

Open **Try the demo**, save the profile and ask **Order dosa**. Expand the tool trace and **How this order was checked**. Follow the path from [web/web.tsx](../web/web.tsx) through [src/server.ts](../src/server.ts), [src/agent/agent.ts](../src/agent/agent.ts) and [src/commerce/commerce.ts](../src/commerce/commerce.ts). Each chat uses a per-user Streamable HTTP MCP connection. An external client calls the same eight typed tools. The backend owns prices, permissions, opening status, diet, listed allergens and ETA. The UI receives a snapshot and freshness marker. The chat server retains approval IDs.

Explain the role of the models. MiniLM ranks candidates and helps identify uncertain requests. FLAN-T5 ranks constrained interpretations. A small Hindi classifier helps distinguish questions and orders. Code checks structured proposals and authoritative state. Phase 10 retained those models and added spending examples, validation and conversational handling. No foundation model was trained in this phase.

### Minutes 2–5 · Separate a question from a change

Use one conversation, starting with that single dosa. If the menu changes, use the displayed unit price.

| Say this | Expected behavior at ₹272 per dosa |
|---|---|
| Could you tell me how much two would cost? | ₹544 estimate. Cart remains ₹272. Expand the single view_cart call. |
| Can we get three and still stay under 700? | ₹816 is ₹117 over the strict ₹699 maximum. Two fit at ₹544. The real cap stays ₹1,000. |
| Add two more, so three in total | Check 1 + 2 = 3 and show a fresh ₹816 preview. |
| Actually, make that three. Wait, just two. | Accept the last unambiguous correction and show ₹544. |
| Add one more so four total | Two plus one is three. Ask one question and leave the cart unchanged. |
| two | Resolve the clarification against the same cart version. |

Open [src/agent/simulation.ts](../src/agent/simulation.ts) and [src/agent/portion-plan.ts](../src/agent/portion-plan.ts). Quote calculation subtracts the current line, adds the proposed quantity and preserves other lines. The maximum affordable count is the remaining budget divided by unit price, rounded down. A quote can only read the basket. It clears pending chat consent. A separate third-party client may still hold a valid preview for the unchanged cart. Group, split and paused baskets do not get personal simulations.

### Minutes 5–8 · Demonstrate two failure recoveries

1. Clear the cart. Send **Order dosa**, **I can only spend 250 rupees**, **Review**, **yes**. The ₹272 cart should remain paused by ₹22 even after a refresh. The old parser lost this limit. [src/agent/recovery.ts](../src/agent/recovery.ts) recognizes price expressions and reserves, [src/agent/followup.ts](../src/agent/followup.ts) identifies a personal limit and the backend persists it through the restrict operation. The backend intersects caps, increments the version and removes the old preview. Try **Mere paas sirf 250 rupaye hain** in a separate demo.
2. Clear the cart. Send **Order paneer**, **I need dairy free food**, **Review**, **yes**. Show the listed dairy and blocked checkout. The original reserved case was misclassified as a new search. A personal requirement now survives the food-category wording. An explicit browsing request such as **Show dairy free options** still has a separate purpose. Catalogue tags cannot rule out cross-contact.
3. Show **Eval → Activity** and identify the blocked turn. [src/agent/spending.ts](../src/agent/spending.ts) compares uncertain financial phrases against positive and contrast examples. The score margin is a similarity difference. It cannot set an amount or approve checkout. A recognized unresolved condition pauses an active basket. The user can clear and restate it.

### Minutes 8–10 · Show explainability and control

Clear the cart and ask **Find dosa**. Mark a dish **Favourite**, then send **Recommend for me**. Use **Less often** and request recommendations again. Expand **Profile → Recommendation memory** to remove a rating or reset history. A vote applies to a dish name across variants. The last 40 explicit choices and at most 10 recent delivered personal orders affect personalized ranking. [src/commerce/taste.ts](../src/commerce/taste.ts) runs after eligibility checks. Favourites cannot restore a blocked dish. Reset clears ratings and sets a timestamp for future recommendations and usual-order lookup. Order receipts remain available.

[web/Checks.tsx](../web/Checks.tsx) displays prices, ETA, diet, quantities and the cart version at the moment of review. Earlier cards are historical snapshots. The current cart and backend decide what can be purchased.

### Minutes 10–12 · Prove checkout authority

Show [tests/phase10-test.ts](../tests/phase10-test.ts). It takes a backend preview, applies a tighter cap, then submits the old ID directly and expects rejection. [src/agent/checkout.ts](../src/agent/checkout.ts) accepts explicit consent in chat. [src/commerce/commerce.ts](../src/commerce/commerce.ts) checks ownership, receipt, expiry and current approval under a transaction lock. Previews expire after five minutes and orders above ₹2,000 require a second confirmation. A third-party client must ask its own human for consent. MCP tokens alone cannot prove who spoke.

For an external-client demonstration run the Inspector journey below. It discovers eight tools and simulates a complete checkout and cancellation.

### Minutes 12–15 · Explain the evaluation honestly

Open **Eval → Experiments**. The [200 authored conversations](../tests/phase10-cases.json) were split before changes, with one reserved case per five prompts. The same AI assistant authored cases and helped implement the system. These are synthetic regression scenarios. They do not provide independent human-language accuracy.

- [Phase 9 baseline](../reports/phase10/baseline.json) passed 108/160 development cases. Sixteen cases allowed a scripted confirmation of a basket despite a missed restriction. Four unexpectedly changed the basket during a question.
- [First reserved run](../reports/phase10/first-reserved.json) passed 39/40. Case 36 was the dairy issue. Once fixed, that example became a regression test. Keep the original result when discussing generalization.
- The first hosted fixture required ₹409 paneer, while the deployed ranker selected a ₹272 dairy dish. Forty setup checks failed before the actual safety turns. The corrected evaluator checks that a single paneer line lists dairy and that the total equals its catalogue price. It preserves the original prompts and requires the hold, failed review and absence of a receipt. Dosa arithmetic still uses ₹272.
- The [organizer tasks](../reports/railway/results.json) are a different set. Five have zero local matches in [both catalogue formats](../reports/railway/feasibility.json). Mention the 35/40 score even when every synthetic case passes. Show a declined purchase, an alternative and the separate approval needed for any change.

## Eight release checks to point to

| Improvement | Evidence |
|---|---|
| Budget and dietary interpretation | [108/160 baseline](../reports/phase10/baseline.json) and [first reserved run](../reports/phase10/first-reserved.json) |
| Conversational corrections | [Versioned edit plans](../src/agent/portion-plan.ts) and the combined-count conflict test |
| Hybrid interpretation | [Spending comparison](../src/agent/spending.ts) and [ingredient comparison](../src/agent/safety-intent.ts) with deterministic validation |
| Read-only simulation | [One-tool assertion](../tests/phase10-test.ts) and an unchanged cart version |
| Reproducible evaluation | [Replay](../reports/phase10/summary.json) passed 160/160 and 40/40 in 612 turns, with no flagged constraint violations, unintended orders or unexpected edits |
| Decision panel | [Price and preview cards](../web/Checks.tsx) and [phone and desktop checks](../tests/phase10-browser.mjs) |
| Personalization and recovery | [Preference ranking](../src/commerce/taste.ts) and [five catalogue alternatives](../reports/railway/feasibility.json) |
| Release audit | [Checkout](../reports/railway/checkout.json) 20/20, [challenge groups](../reports/railway/challenges.json) 76/76, [repeated organizer tasks](../reports/railway/repeated.json) 105/120 with no detected violations and [completed load retry](../reports/phase10/load.json) 14/14 |

The hosted application revision above was measured before the final documentation and reports update. The first load attempt lost its connection and was repeated. Use the new URL status and CI run alongside the historical results. Availability checks sample the service and cannot guarantee uninterrupted hosting.

## Reproduce on Windows

Follow [setup](../README.md#run-locally) first. Start the sandbox with `npm.cmd run sandbox`. In a second PowerShell terminal run the following from the repo root.

```powershell
$env:BASE="http://127.0.0.1:4318"
$env:REPORT_DIR="data/rehearsal10"
npm.cmd run typecheck
npm.cmd run test:phase10
npm.cmd run browser:phase10
npm.cmd run test:inspector:journey
npm.cmd run eval:phase10
npm.cmd run eval:phase10 -- --final
npm.cmd run eval
```

Run the Inspector install command from the README once if necessary. The evaluation script uses fresh accounts and three workers. Account creation may wait a minute when rate limited. Report latency measures each chat request plus the account state read. Zero API spend reflects on-server inference and excludes hosting costs. Browser speech events were simulated. A real microphone and a live human interview remain separate checks.
