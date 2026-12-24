# Twiggy Genie • The final rehearsal

[Live demo](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Submission form text](../SUBMISSION.md) · [Architecture](../ARCHITECTURE.md) · [Recorded results](../reports/railway/results.json) · [Public deployment checks](https://github.com/mahajansahil026/twiggy-genie/actions/workflows/availability.yml)

The interview is a single 15–20 minute attempt, worth half the Round 2 result. Rehearse the following sequence with a timer and say the answers aloud in your own words. Use only synthetic data and close anything that shows tokens, account details or billing. No real food is dispatched.

## 1. Start with a user problem • 0–2 min

Open **Try the demo** in a private window. Show the Bengaluru vegetarian profile with a ₹500 budget. Ask **Order dosa or pizza under ₹120, no peanuts**. Answer **Masala dosa please**. Point out the ₹119 ceiling, the reason for no exact match and the empty cart. Decline with **no**. This demonstrates a follow-up carrying both a budget and a restriction. A cheaper substitute needs explicit selection.

## 2. Demonstrate a failure and its fix • 2–4 min

Ask **order dosa within 15m**. The old parser missed the abbreviated time and could preview a 19-minute dish. [src/agent/dialogue.ts](../src/agent/dialogue.ts) normalizes units and [src/agent/recovery.ts](../src/agent/recovery.ts) calculates whole-minute limits. Check the displayed explanation or eligible alternatives. Next ask **order dosa, I cannot eat peanuts or sesame**. The ingredient list contains an unverified tag. Explain why [src/agent/restrictions.ts](../src/agent/restrictions.ts) asks for a different request. A catalogue cannot establish real kitchen safety.

## 3. Show a safe order • 4–7 min

1. In a clean demo, type **order dosa under ₹300, within 30 min, no peanuts**. Show the tool trace and the cart. At ₹272 the effective order cap is ₹299, so ₹27 remains. The profile still says ₹500.
2. Try **make it two**. ₹544 is over both limits. Show that the stored quantity is still one. Say **yes** and point out that the edit retired the old approval.
3. Type **review**. Inspect the quote, say **yes**, and show the status. Let this personal order reach DELIVERED while you explain the code. For a cancellation demo use a separate order during PLACED or ACCEPTED.
4. After delivery try **find my usual** and then **find my usual under ₹200**. The first search can return the exact dish. The second checks the new limit. Neither should add automatically.

## 4. Trace one request • 7–10 min

Open [src/server.ts](../src/server.ts), [src/agent/agent.ts](../src/agent/agent.ts), [src/commerce/commerce.ts](../src/commerce/commerce.ts) and [src/storage/db.ts](../src/storage/db.ts) side by side.

- React sends text with the session bearer. Express streams tool events and the reply. The agent connects to the authenticated Streamable HTTP endpoint at `/mcp`. An external client discovers the same eight tool names. The [README](../README.md#mcp-client-setup) includes the test token contract.
- [src/agent/focus.ts](../src/agent/focus.ts) extracts a short phrase with FLAN-T5 Small. If it cannot verify the phrase or sees negation, it retains the original request. After eligibility checks, [src/agent/rank.ts](../src/agent/rank.ts) uses MiniLM for relevance and preference sorting. For **Which would be easiest on my wallet?**, the sort changes and the dietary filters remain in force.
- Search uses the city, open flag, diet and allergen tags, rating, combined spend, prep time and distance-based travel. Menu descriptions are discarded during import, including the eight injection fixtures.
- Explain the different streams. Chat emits newline-delimited events as the agent works. Tracking uses server-sent events from a session-checked database snapshot. A changed status is pushed on the next poll.

## 5. Defend confirmation in code • 10–12 min

**Why is the confirmation ID necessary?** Every tool client needs the same rule. Preview creates a five-minute one-time ID. The current account stores its hash and a digest of the receipt. Placement locks the account row, recomputes eligibility and totals, checks the ID, digest and expiry, and writes a receipt and clears the cart in one transaction. A competing request sees a retired preview. An external assistant still has to show the quote and obtain consent.

**What happens above ₹2,000?** The first approval produces another challenge. The subsequent call needs both IDs. Exactly ₹2,000 follows the ordinary path. A split plan considers the combined amount for that first check. The companion still requires its own separate checkout. A group preview freezes guest additions. Reopening retires the quote.

## 6. Defend the measurements • 12–15 min

Show the Eval panel's recorded build ID. It identifies the benchmarked version. The live health URL identifies the current release. Keep the two distinct.

- The 40 supplied cases have 13 distinct texts. The recorded runs yielded 35 exact passes and 105/120 over three trials. Zero detected violations covers the assertions exercised. The 15 private judging tasks are unavailable.
- Cases 5, 15, 20, 29 and 34 remain incomplete. Ten paneer biryanis on a ₹400 budget cannot trigger the expected over-₹2,000 confirmation. The other four lack eligible exact chicken biryani or dessert results. The nine accepted alternatives across the three runs count separately.
- Show [tests/phase6.ts](../tests/phase6.ts). It verifies the shortlist, saved cart and absence of unintended orders. The 24 targeted cases include new features. They do not measure ordinary traffic accuracy. [tests/lifecycle.mjs](../tests/lifecycle.mjs) separately observes delivery, private memory, isolation, and stream closure.

## 7. Explain your ownership • 15–18 min

Review [AI_USAGE.md](../AI_USAGE.md). Choose one patch that you have personally inspected. Predict the behavior before running it, demonstrate the actual result, then explain what could still go wrong. Discuss the single replica, temporary conversation state, limited language grammar, simulated voice tests, and the optional untested OpenAI interpreter. A useful next experiment compares missed exclusions and false refusals on held-out multilingual requests.

### Quick checks before the interview

The public check is read-only. Use a local, built sandbox for practice that creates orders. Follow the [setup](../README.md#run-locally) first. In PowerShell, run `npm.cmd run sandbox` in one terminal and use another for these commands.

~~~powershell
npm.cmd run check:live
$env:BASE = "http://127.0.0.1:4318"
$env:REPORT_DIR = "data/practice"
npm.cmd run test:phase6
npm.cmd run test:inspector
npm.cmd run eval
~~~

Install the Inspector once with `npm.cmd run inspector:install`. Review your camera and microphone before entering the single attempt. Never display a real bearer token or an invite link during the interview.
