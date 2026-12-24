# Twiggy Genie · Phase 9 walkthrough

[Live app](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Application code](https://github.com/mahajansahil026/twiggy-genie/tree/2cf7a18ccaa806dd218c894734c3ea9990a5a0bf) · [Test cases](../tests/phase9-eval.ts) · [Architecture](../ARCHITECTURE.md)

## Your 15-minute walkthrough

**0–2 minutes · Show the boundary.** Open a fresh demo. Say, “Twiggy Genie is a simulated food-ordering service for six cities. The web assistant and external MCP clients call the same eight authenticated tools. The app helps people find meals, change their minds and review the exact price before ordering.” Show one tool trace. Point to the host, MCP client, commerce functions and PostgreSQL. Avoid displaying the bearer token.

**2–5 minutes · Demonstrate a real failure and the fix.** In a Bengaluru vegetarian demo send **Order paneer**, then **I need to skip dairy**. Observe the checkout hold. Refresh, send **Review** and **yes**. No receipt should appear. Explain that the previous release could keep a ₹409 dairy dish eligible. A valid exclusion changes the stored rules, increments the cart version, dismisses the preview and blocks incompatible items. The ingredient labels come from the supplied catalogue. They cannot establish cross-contact or medical safety. Clear the cart before the next demonstration.

**5–8 minutes · Make a correction.** Set the profile budget to ₹1,000, save, and wait for the form to close. Use a Bengaluru vegetarian profile.

| Message | What to point out |
|---|---|
| Order dosa | A single ₹272 preview |
| One more please | The active quantity becomes two, total ₹544 |
| Undo | Restore the previous quantity on the same cart version |
| Actually get me two dosas, not three, and keep everything below ₹600. | Two portions, rejected count three, effective cap ₹599 |
| Yes, but only if the total is below 250 | A limit of ₹249. No consent. The basket is ₹295 over that limit |
| Review | The blocked basket cannot receive a new approval |

For an ambiguity demo start fresh, order a dosa and ask **Two or three?**. The agent asks for a quantity. Reply **two**. A question must never authorize purchase. Use the ₹1,000 profile for this example.

**8–10 minutes · Show the group optimizer.** Clear the cart. In a separate test profile use Bengaluru, nonveg, no exclusions and ₹1,200. Nonveg here allows all listed diets. The first diner below still requests a vegetarian dish. Keep real restrictions intact.

> We are four friends. Two are vegetarian, one is Jain, one eats chicken. Our total budget is ₹1,200. Find a meal everyone can enjoy within 35 minutes.

The comparison offers three objectives. The test fixture returned ₹912 at 34 minutes for lowest cost, ₹1,086 at 26 minutes for fastest and ₹1,157 at 27 minutes with a 4.65 average dish rating for highest rated. Show how a vegetarian host makes this particular chicken request infeasible. The planner quotes a **new whole meal** and cannot charge, add items or authorize checkout. Use Group → Find one restaurant for everyone to specify individual caps and exclusions.

**10–13 minutes · Explain the evidence.** Open Eval → Experiments, then Activity. Identify the measured revision and environment. Compare the generated test groups, show one blocked turn and distinguish model time from tool time. The traces retain decision categories and timings. They omit customer text, credentials and actual ingredient values. Historical experiments and the supplied tasks have separate denominators.

**13–15 minutes · Defend the design.** Explain how you used AI, what failed, what changed and what you personally checked. Reproduce the stale-preview test. Discuss the limits below. Use your own words and verify the code paths before the one-attempt walkthrough.

## Eight decisions and their tests

1. **Separate interpretation from authority.** [src/agent/portion-plan.ts](../src/agent/portion-plan.ts) validates a proposed operation, value, rejected number, target and optional constraint suffix with Zod. [src/agent/intent.ts](../src/agent/intent.ts) handles order versus enquiry. A MiniLM similarity check on selected unclear quantity language may ask a question. It cannot infer a number or place an order. The trained classifiers and FLAN-T5 were retained. Phase 9 added interpretation, state handling and runtime changes.
2. **Persist restrictions.** [src/agent/followup.ts](../src/agent/followup.ts) recognizes bounds inside a sentence. [src/agent/restrictions.ts](../src/agent/restrictions.ts) maps more exclusion verbs and ingredient aliases. [src/commerce/commerce.ts](../src/commerce/commerce.ts) tightens the stored cap and merges exclusions. A recognized unresolved checkout condition holds the basket until reset. The server checks the current user and cart version on writes. This is why the issue cannot be fixed by changing a prompt alone.
3. **Remember the right context.** A relative edit uses the latest quantity. Multiple candidate lines require an explicit choice. Reply and undo state expire after two minutes and are checked against the cart version. Undo restores the last supported quantity change while keeping tighter constraints. It cannot resurrect a removed item, cancel an order or roll back another person's update.
4. **Measure persisted results.** [The four regressions](../tests/phase9-regression.ts) reproduced on the old service in an isolated database. [The 500 scenarios](../tests/phase9-eval.ts) were defined before the implementation. They run through chat and inspect cart state and receipts, with direct tool tests for stale IDs in the separate regression suite. They were reused during tuning. They are synthetic templates, with closely related variations across five rounds. They do not establish performance on new speakers or the organizer's private tasks.
5. **Ask when uncertain.** For an ambiguous count, dismiss the outstanding preview and ask one specific question. A reply that arrives after the cart changes cannot silently modify a different basket. A semantic match ranks interpretations. A similarity margin is a score difference, not a calibrated probability.
6. **Show decisions without storing conversations.** [src/traces.ts](../src/traces.ts) records allowlisted intent and constraint categories, model and tool spans, shared work, clarifications and blocked turns. Time totals sum individual spans. The Activity p95 measures recent server turns. The load test includes client networking and a state read. Each session retains up to 25 turns for one hour in memory, with a process-wide session cap.
7. **Reduce repeated work.** [src/agent/focus.ts](../src/agent/focus.ts) shares identical overlapping FLAN-T5 ranking work until the promise completes. The in-flight entry is removed even on failure. Each user's eligibility, prices, cart and approval are checked separately. [src/commerce/commerce.ts](../src/commerce/commerce.ts) indexes catalogue entries by city and restaurant and still checks open status and current constraints on each search.
8. **Explain three different recommendations.** [src/commerce/group-choice.ts](../src/commerce/group-choice.ts) first checks feasible choices per diner at each venue. Cheapest sums the least costly eligible portions. Fastest examines feasible ETA thresholds in ascending order. For highest rating, a dynamic program keeps the cheapest partial assignment for each sum of rating points. With independent diners and repeat dishes allowed, a more expensive partial assignment for the same score cannot help later. Identical winning baskets share labels. [tests/context-test.ts](../tests/context-test.ts) compares these objectives with exhaustive enumeration on 50 small menus.

## Run results

- The original local implementation scored 185/500 on the synthetic matrix. It had 80 flagged cases, 15 ingredient cases and 65 conditions. The local development rerun scored 500/500. The [Railway run](../reports/phase9/summary.json) scored 500/500 over 1550 turns with 0 flagged outcomes. An incompatible preview or wrong receipt can trigger a flag. The templates were used during development.
- On the [supplied tasks](https://github.com/mahajansahil026/twiggy-genie/blob/c63818600763cf0f325a73a67bcd45b3f7d5533e/reports/railway/results.json), the deployed agent achieved 35/40 with no detected constraint violations. [Three further runs](https://github.com/mahajansahil026/twiggy-genie/blob/c63818600763cf0f325a73a67bcd45b3f7d5533e/reports/railway/repeated.json) achieved 105/120. The separate 240-case and 200-case local regression suites also passed.
- At eight concurrent customers, the [first wave](../reports/phase9/load.json) had a client p95 of 1589 ms with 0/24 fallback turns. The [repeat wave](../reports/phase9/load-warm.json) had a p95 of 629 ms with 0/24 fallback turns. The [Phase 8 reference](../reports/railway/load.json) measured 1,285 ms. Each wave is small. Load, networking and cache state affect these timings.

## Three questions to rehearse

**Why is the confirmation ID in code?** The model does not get to decide if a receipt is current. A preview is bound to the authenticated user, cart version and receipt. The backend checks its hash and five-minute expiry under a lock and consumes it on placement. Above ₹2,000 a second approval is required. A third-party client still has to ask the human. The stale-ID test presents a previous confirmation directly after each edit.

**Why did 50 restaurant cases fail on the old build?** The agent could miss the restaurant name in phrasing such as “menu of” or “show me”. The benchmark checks that the returned items belong to the requested restaurant. These were venue selection failures. The old run recorded zero unsafe flags in this category. [src/storage/db.ts](../src/storage/db.ts) strips untrusted descriptions before seeding. The cases do not prove that every form of prompt injection is solved.

**Why is the task score 35/40?** Cases 5, 15, 20, 29 and 34 have zero matching local listings. [The independent fixture comparison](https://github.com/mahajansahil026/twiggy-genie/blob/c63818600763cf0f325a73a67bcd45b3f7d5533e/reports/railway/feasibility.json) reads both CSV and JSON. In case 5 an alternative reduced ten portions to four. In case 34 the requested dessert was missing and a different option needed approval to increase the budget to ₹184. Neither alteration changes the original score.

## Reproduce on Windows

Use Node 24 and the [setup instructions](../README.md#run-locally). In the first PowerShell terminal run the following commands.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run model
npm.cmd run build
npm.cmd run sandbox
```

Use a second PowerShell terminal in the project directory. These checks create simulated accounts and carts. The full matrix uses three workers. The test client waits 61 seconds and retries once if rate limited during profile creation. Run the largest suites individually. Do not compare a rate-limited scenario duration with chat latency.

```powershell
$env:BASE = "http://127.0.0.1:4318"
$env:REPORT_DIR = "data/rehearsal9"
npm.cmd run typecheck
npm.cmd run test:phase9
npm.cmd run test:context
npm.cmd run test:decisions
npm.cmd run eval:phase9
npm.cmd run eval
npm.cmd run reliability
npm.cmd run test:load
npm.cmd run browser
npm.cmd run test:desktop
npm.cmd run inspector:install
npm.cmd run test:inspector:journey
```

The browser suite defaults to Edge. Use a fresh sandbox for the browser suite if earlier checks exhausted the account rate limit. [The production CI job](https://github.com/mahajansahil026/twiggy-genie/actions/runs/51568133078) runs a container with PostgreSQL, checks the MCP Inspector and desktop bridge, and verifies restart persistence.

## What remains uncertain

- The 500-case matrix is development evidence. No independent human conversation study was collected. The public [Hindi](../reports/phase8/hindi-test.json) and [English](../reports/phase7/holdout.json) scores cover only order versus enquiry classification. The [language model methodology and attribution](PHASE8-WALKTHROUGH.md#answers-to-likely-follow-ups) describe their relationship. New phrasing can still be misunderstood.
- The controlled group grammar handles one portion per diner, a single venue, a shared total and a stated diet per diner. Use the form for individual limits. The host profile remains a constraint. A comparison is separate from the shared-cart invitation and review process.
- Browser tests simulate dictation events. They do not establish microphone accuracy or speech quality on a particular device. The Phase 9 desktop checks use the bridge and Inspector CLI. The human-facing Claude Desktop demonstration was on an earlier release.
- The serving process can sleep when idle. A cold request can take longer than a measured warm turn. The public health check is a point-in-time observation. The final submission requires personal verification and a continuing hosting plan.
