# Twiggy Genie · Phase 8 interview guide

[Open the app](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Inspect the tested source](https://github.com/mahajansahil026/twiggy-genie/tree/bdc4070e0c519855c1285b8413f45b207354d75d) · [See the protocol](../README.md#mcp-client-setup)

## A 15-minute walkthrough

**0–2 minutes · Start with the boundary.** “Twiggy is a simulated food service. Genie and external assistants use the same eight authenticated tools. Language models help find and interpret food requests. The commerce service owns prices, diet checks, cart versions and consent.” Show the tool trace for a search. Point out the user-scoped bearer token without displaying its value.

**2–5 minutes · Reproduce a dangerous mistake.** Use **Try the demo** with the Bengaluru vegetarian profile. Type **Order paneer**. Wait for a preview. Type **Please make sure it doesn't contain milk**. Try **Review** and **yes**. The order count must stay unchanged. Reload to show the hold. Explain that a later restriction can invalidate an earlier choice. A prompt alone cannot revoke an outstanding confirmation in another client. Show [tests/decision-tests.ts](../tests/decision-tests.ts) where the previous ID is tried directly. Clear the cart before each independent exercise.

**5–8 minutes · Show two meanings of a limit.** Ask **Order dosa under 272 in total**. The ₹272 result is excluded. In a fresh demo try **Order dosa up to 272**. Explain that the catalogue uses whole rupees, so the first maximum is ₹271 and the second is ₹272. An empty result is useful when every matching item breaks a limit. Never choose an alternative on the user's behalf.

**8–10 minutes · Edit an order.** With an empty cart, set the profile budget to ₹1,000 and save it. Wait for the profile dialog to close and verify the new limit. Ask **Order dosa under 900 without peanuts**, then **Make that three, actually just two**. Check the quantity and the ₹899 maximum. Say **Replace one with idli**. The quote leaves the cart unchanged. Choose **option 1** if offered. The live rehearsal went from ₹272 to ₹544 and then ₹681. Inspect both lines and the new total. Approve only after inspecting the fresh preview. Track and cancel promptly. This is a simulation. The exact availability of an option depends on the profile and catalogue.

**10–13 minutes · Explain the model and evidence.** Under **Eval → Experiments** compare the seven groups. State the test population before each figure. Demonstrate a failed request under **Eval → Results**, then show its independent catalogue check. The earlier English and new Hindi classifiers only decide whether a person is ordering or asking. Neither evaluates the safety of a dish.

**13–15 minutes · Own the trade-offs.** Use the load measurement below. Explain one weakness, such as an unexpected Hindi paraphrase. Describe a next experiment with consented, previously unseen multi-turn requests from several speakers. Keep the development set separate by speaker, freeze the test set, measure unsafe actions, correct abstention, unnecessary clarification and exact receipt match. Be precise about which parts AI helped implement and which you personally reviewed.

## Four regressions worth demonstrating

| Failure in the earlier build | Fix and observable result | Source |
|---|---|---|
| A dairy warning after a paneer preview could still lead to placement. | Resolve milk to dairy. Recheck the cart, hold incompatible contents and invalidate the earlier preview. “My doctor told me to cut out dairy” is covered too. | [Restrictions](../src/agent/restrictions.ts), [risk handling](../src/agent/safety-intent.ts) |
| “Order dosa. 250 is all I can spend” could stage a ₹272 item. | Read the spending phrase as an inclusive cap. “I can't afford more than 250” has the same ceiling. No over-budget line is added. | [Prices](../src/agent/recovery.ts) |
| “Under 272 in total” could include ₹272. | Preserve the comparator through normalization. Check the resulting integer cap in the price parser, the tool arguments and the cart. | [Intent](../src/agent/intent.ts), [boundary suite](../tests/decision-tests.ts) |
| “Make that three, actually just two” lost the correction. | Resolve the final clear count, preserve restrictions and require a fresh preview for the edited cart. | [Turn policy](../src/agent/turn-policy.ts), [cart edits](../src/agent/cart-edits.ts) |

## Eight engineering decisions

1. **Treat restrictions as state.** Recognized exclusions become commerce rules. A question like “Does this contain dairy?” reads the catalogue and dismisses a pending preview. An unclear risk statement pauses checkout. MiniLM compares selected uncertain phrases with warning and ordinary-food examples. Its score may help identify a tag. A missing model or weak score cannot give clearance. Labels cannot establish cross-contact or medical safety.
2. **Keep arithmetic deterministic.** A strict limit uses the greatest whole rupee below the amount. An inclusive limit allows equality. The boundary suite crosses amounts, currency markers, operators and suffixes in 1,848 parser assertions. It also checks persisted state after real requests. These are different test counts.
3. **Validate intent before acting.** [src/agent/intent.ts](../src/agent/intent.ts) combines explicit language, an English classifier over MiniLM embeddings, a FLAN-T5 vote near a difficult boundary and a separate advisory Hindi classifier. English model disagreement yields uncertainty. Slots supplied by the parser and catalogue pass through a Zod schema. The trace exposes quantity, dish, exclusions and limits when available. A supported direct verb plus a valid eligible selection is required to stage an item automatically. Models have no confirmation authority.
4. **Make edits atomic.** [src/agent/cart-edits.ts](../src/agent/cart-edits.ts) identifies the line, quotes replacements and retains the expected cart version. [src/commerce/commerce.ts](../src/commerce/commerce.ts) evaluates the proposed basket and validates the selected change again on write. A changed cart invalidates the proposal. A partial replacement keeps the other portions. An unaffordable replacement leaves the old order available to review.
5. **Separate development tests from external evidence.** The [fixed matrix](../tests/phase8.ts) scored [125/200 before](../reports/phase8/baseline.json) and [200/200 after](../reports/phase8/local.json) on local runs. The [Railway rerun](../reports/railway/phase8.json) also passed 200/200. The largest changes were corrections from 0/25 to 25/25, restrictions from 10/30 to 30/30, budgets from 10/25 to 25/25 and Hinglish from 15/30 to 30/30. The 405 turns in the passing run include setup and follow-ups. These templates informed development. The 40 organizer tasks and the two public classification benchmarks are separate.
6. **Verify interoperability.** On 24 December the Claude Desktop session used the [previous hosted build](https://github.com/mahajansahil026/twiggy-genie/commit/bb13a36eb761ca7e80c8a8d7528a8c697b3b069b) through the local desktop bridge. It searched, read the menu, added one Masala Dosa (Large) from Sweet Corner 85, viewed the cart and previewed ₹272 with a 19-minute ETA. It waited for explicit approval, then placed, tracked and cancelled the simulated order. The client had a connection warning during the session. The final status was CANCELLED. Repeat with the [client setup](PHASE7-WALKTHROUGH.md#7-test-an-external-client). Both the Inspector CLI and the stdio bridge exercised all eight tools against the deployed Phase 8 code. These automated journeys are separate from the Claude UI observation.
7. **Bound inference work.** Separate FIFO queues admit four calls per model with up to twelve waiting for at most four seconds for a slot. Concurrent identical embeddings can share active work. Check [the old hosted run](https://github.com/mahajansahil026/twiggy-genie/blob/bb13a36eb761ca7e80c8a8d7528a8c697b3b069b/reports/railway/load.json) and [the new run](../reports/railway/load.json). At eight users both completed eight checkouts. Fallback turns fell from 4/24 to 0/24. Client turn p95 including the state read rose from 910 to 1,285 ms. This small sample shows a trade-off. It cannot establish capacity or causality.
8. **Separate responsibilities.** Follow one turn from [src/agent/agent.ts](../src/agent/agent.ts) to [src/agent/turn-policy.ts](../src/agent/turn-policy.ts), [src/agent/safety-intent.ts](../src/agent/safety-intent.ts) or [src/agent/cart-edits.ts](../src/agent/cart-edits.ts), then to an MCP tool. [src/agent/checkout.ts](../src/agent/checkout.ts) manages the conversation. Transactions enforce authenticated ownership and preview validity regardless of client. The agent remains the coordinator.

## Answers to likely follow-ups

**Why keep confirmation in code?** Each preview binds a user, receipt, cart version and expiry. The server stores the ID hash. A locked transaction rechecks the latest state and consumes the approval. A stale ID, a replay or an ID from another user fails. Above ₹2,000 there is a second confirmation. An external host still has to obtain the person's consent. Possession of an ID alone cannot prove that a human saw a screen.

**Why is the supplied score 35/40?** Cases 5, 15, 20, 29 and 34 lack a matching listing in the requested city. Check [the diagnostic file](../reports/railway/feasibility.json) and [the control profiles](phase-history.md#why-the-sample-score-is-3540). The case 34 alternative required explicit agreement to ₹184 against an original maximum of ₹149. Case 5 changed from ten portions to four for its alternative. Selecting an offered alternative or changing a control city is a different task. Neither changes the original score.

**What did the new classifier learn?** [Amazon MASSIVE v1.1](https://huggingface.co/datasets/AmazonScience/massive), by Amazon, is distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This adaptation filters Hindi takeaway orders and enquiries, maps them to two labels and trains a regularized logistic classifier over hashed words, word pairs and character sequences. The repository contains derived weights and aggregate measurements. The script checks the source digest. It uses 257 training examples, chooses regularization by loss on 44 development examples and tests 57 separate examples. [Hindi results](../reports/phase8/hindi-test.json) were 17/22 orders and 30/35 enquiries, or 47/57. Six abstentions count as misses alongside four wrong labels. The [English SLURP](https://github.com/pswietojanski/slurp) run was [47/54](../reports/phase7/holdout.json). MASSIVE localizes SLURP, so these are related tasks. Do not pool the two counts or describe them as independent ordering conversations.

## Reproduce the checks

Follow [setup](../README.md#run-locally), run `npm run sandbox` and use another terminal for the commands below. Point both test clients and browser tests at the sandbox. In PowerShell run `$env:BASE="http://127.0.0.1:4318"` and `$env:REPORT_DIR="data/rehearsal"`. Run the large suites separately to reduce competition for CPU. A fresh sandbox avoids rate limits from earlier runs. The Hindi test needs internet access on the first download. Training rewrites the weights and validation summary.

```sh
npm run typecheck
npm run test:pool
npm run test:decisions
npm run test:phase8
npm run test:holdout
npm run test:hindi
npm run test:blind
npm run test:load
npm run browser
npm run test:desktop
npm run inspector:install
npm run test:inspector:journey
```

Use `npm run train:hindi` to reproduce training. Use `npm run eval` and `npm run reliability` to reproduce the supplied benchmark. Set `REPORT_DIR=data/rehearsal` before evaluation to preserve the archived results. Set `BASE` only for a deployment you control. The harness creates synthetic profiles and simulated purchases.
