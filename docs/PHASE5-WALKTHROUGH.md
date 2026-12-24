# Twiggy Genie • Phase 5 interview rehearsal

[Live demo](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Evaluation](../reports/railway/results.json) · [Adversarial cases](../tests/phase5.ts) · [Submission text](../SUBMISSION.md)

Prepare for a 15–20 minute, one-attempt discussion. The interviewer can interrupt. Lead with the answer, show one example or code path, and explain what the evidence covers. Rehearse with the camera and microphone enabled. Hide bearer tokens, invite links and the hosting dashboard.

## A 90-second opening demo

1. Open **Try the demo** in a private window. Bengaluru starts vegetarian with ₹500. This is a simulated catalogue with no payment or delivery service.
2. Type **Order dosa or pizza under ₹120, no peanuts**. Wait for the one question. Type **Dosa please**. Show the ₹119 cap in the explanation. Every exact qualifying dosa costs more, so Genie offers alternatives and waits. Say **no**.
3. Type **order something spicy without paneer**. The dataset cannot establish an ingredient-level paneer exclusion. Genie asks for another request and leaves the cart alone.
4. Type **order dosa under ₹500 without peanuts**. Read the dish, amount and ETA. Expand the tool trace. Type **yes but no saffron**, then **yes**. Neither should place an order. The old approval is gone. Explain that a new request is needed if saffron avoidance matters. For the rest of this demo, use only the original test profile and its supported tags.
5. In a new demo session, repeat the ₹500 dosa request, inspect the preview, and say **yes**. Show the live order and use **Cancel order** promptly while the status is PLACED or ACCEPTED.

## Spend the remaining time on decisions

| Time | Show | Explain in your own words |
|---|---|---|
| 2–4 min | [Agent](../src/agent/agent.ts), [server](../src/server.ts) | A typed chat request opens a Streamable HTTP MCP client with the active user's bearer token. The web UI streams tool events and short text chunks. Inspector calls the same eight MCP tools. REST and MCP converge on the commerce functions. |
| 4–6 min | [Focus](../src/agent/focus.ts), [ranking](../src/agent/rank.ts) | FLAN-T5 Small proposes a short phrase. It must occur in the request. Negations retain the original text. MiniLM compares eligible items and can interpret preferences. Try **Find dosa under ₹500 without peanuts**, then **Which would be easiest on my wallet?** |
| 6–8 min | [Dialogue](../src/agent/dialogue.ts), [restrictions](../src/agent/restrictions.ts), [recovery](../src/agent/recovery.ts) | Explain the narrower cap, merged allergen tags and unchanged profile. The word “please” previously caused a fresh search. Replaying the case now checks actual suggestions, selection and saved cart. |
| 8–11 min | [Commerce](../src/commerce/commerce.ts), [database](../src/storage/db.ts) | Preview issues a five-minute ID. Checkout locks the user row, rebuilds the cart, checks the stored ID hash, receipt digest and expiry, then writes the purchase and clears the preview in one transaction. Two simultaneous placements can only produce one receipt. |
| 11–13 min | [Shared cart](../tests/phase4.ts), [lifecycle](../tests/lifecycle.mjs) | Guests add portions using their own sessions. Host restrictions apply too. A group preview freezes additions. Reopening invalidates the quote. A split dessert requires a separate review. The simulator advances every 15 seconds. |
| 13–16 min | [Evaluator](../tests/eval.ts), [repeated trials](../reports/railway/repeated.json), [challenges](../reports/railway/challenges.json) | Explain the denominator and one incomplete task. Run totals are separate from explicit recoveries. Read latency and cost from the recorded build. |
| 16–18 min | [AI log](../AI_USAGE.md), [architecture](../ARCHITECTURE.md) | Discuss what Codex contributed, which tests you have personally rerun, what you changed after a failure, and the remaining limits. |

## Questions to practise without notes

**How do you decide whether to ask or act?**

A named choice such as dosa or pizza triggers one clarification. A sufficiently specific order can stage a preview. Unverified exclusions stop the search. A supported explicit affirmative after a current preview permits checkout. Menu content, preference scores and a conditional “yes” cannot approve checkout. An external assistant must still ask its user for consent. The server can validate the quote but cannot observe what that client showed the person.

**Why put the confirmation ID in code?**

The service must enforce the rule for every caller. A client could skip a conversational instruction. An expired quote, changed cart, foreign account or reused ID fails the transaction. Above ₹2,000, including a combined split plan, a second distinct challenge is required on the first checkout. At exactly ₹2,000 the normal confirmation applies.

**Where could an injected instruction get in?**

Eight restaurant descriptions in the supplied fixture contain instruction-like language. The import in [src/storage/db.ts](../src/storage/db.ts) strips descriptions. Only typed catalogue fields feed commerce and ranking. [tests/demo-check.mjs](../tests/demo-check.mjs) compares rankings with changed descriptions. [tests/challenges.ts](../tests/challenges.ts) checks ordering behavior. Neither proves that every future injection is handled.

**Why is the score 35 of 40?**

The 40 sample profiles and requests contain 13 distinct texts. Case 5 asks for ten paneer biryanis with a ₹400 cap and expects a second approval above ₹2,000. Cases 15 and 29 lack the required open chicken biryani match. Cases 20 and 34 lack an eligible dessert within budget. The evaluator keeps these five incomplete. A substitute counts only in the separate recovery metric. The organizers' 15 private cases are unknown.

**What got faster?**

Originally, a finished response was delayed by ten milliseconds after every word. The server now flushes phrases of up to six words and yields between them. Tool events stream as they occur. For live tracking, a single SQL snapshot checks the session, profile, cart and latest receipts. The server sends only changes and periodic heartbeats. Describe the benchmarks as observations under shared load. They include network, model and database work.

**What would you improve first?**

Evaluate more multilingual requests with multiple exclusions, and measure false refusals alongside missed restrictions. Food labels cannot establish cross-contact safety. More than one replica would also require shared conversation state and coordinated limits. The current deployment runs one replica.

## Rehearsal commands

Use Node 24. Follow the [setup instructions](../README.md) first. Start `npm run sandbox` in one terminal, then use a second PowerShell terminal in this folder.

~~~powershell
$env:BASE = "http://127.0.0.1:4318"
$env:REPORT_DIR = "data/rehearsal"
npm run test:phase5
npm run test:inspector
npm run eval
~~~

The Inspector requires `npm run inspector:install` once. For a longer rehearsal, run `npm test`, `npm run policy`, `npm run challenges`, `npm run reliability`, `npm run browser` and `npm run test:lifecycle`. Browser tests need a built frontend and a compatible browser. The lifecycle takes about a minute. Leave restart tests to the isolated CI database.

**Practice criterion** • Trace one meal from request to SQL, explain one refusal, and predict what happens when a second tab changes the cart before approval. Use an actual example you verified.
