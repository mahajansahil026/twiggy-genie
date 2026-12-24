# An 18-minute Twiggy walkthrough

For Phase 2, see the [six-minute demo and practice answers](PHASE2-WALKTHROUGH.md). Use these as study notes. Run each example and describe the observed result in your own words. Be explicit about what Codex authored, what you changed and what you personally tested.

## 0–2 min • Show the task

Open Try the demo. The default profile is vegetarian in Bengaluru with ₹500. Ask “Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I am vegetarian”. Open the tool trace. Explain that the extra ₹300 request restricts this cart and that “under” means at most ₹299 for integer prices.

## 2–4 min • Explain the data

Open src/storage/dataset.ts, src/storage/db.ts and src/commerce/commerce.ts. Follow D2114 back to restaurant R085. The import verifies a SHA-256 checksum and drops descriptions before saving 120 restaurants and 3,000 dishes. Show the dish tags, preparation time and travel component in the UI. The estimated time depends on coordinates. A missing allergy tag is not evidence of kitchen safety.

## 4–6 min • Explain the AI

Open src/agent/agent.ts at interpret, then src/agent/rank.ts. With no cloud key, patterns extract constraints and MiniLM turns text into vectors. A dot product between normalized vectors measures semantic similarity. Eligibility comes first, so a high similarity cannot rescue a blocked dish. The optional OpenAI path produces structured search parameters. It cannot grant consent. This implementation streams events and progressively displays deterministic reply text.

## 6–8 min • Change the cart

Ask “make it two”. Two ₹272 portions cost ₹544 and fail the cap. Verify the original quantity stays one. Say “yes” after the failed edit and observe that Genie asks for a review. With an empty cart, the same quantity request should trigger one focused question. With multiple items, specify the item using the quantity controls.

## 8–11 min • Show MCP and approval

In Connect, generate a private token. Never display the token on a recording. Connect Inspector to the same /mcp origin with the bearer header. List eight tools and use view_cart. Change quantity from the external client and watch the web panel update. Call preview_order, then edit the cart and try the old ID. Explain why checkout fails.

Open src/commerce/commerce.ts at run. Explain account locks, the snapshot digest, expiry and clearing a consumed preview. Run npm test against the sandbox. Show the concurrent placement assertion. With a fresh ₹3,000 budget and eight D2114 portions, the ₹2,176 quote requires two separate approvals. An earlier ₹299 cart restriction must first be cleared.

## 11–13 min • Track a delivery

Review, then confirm one simulated order. Wait 15 seconds per stage. Explain how the simulator derives status from the placement timestamp. Demonstrate cancellation before preparation on a separate order. Show the completed order suggestion after refreshing the app.

## 13–15 min • Explain an evaluation failure

Open Eval and inspect case 15. Delhi has no open exact chicken biryani listing. The first implementation offered a generic refusal. The revised search preserves dietary, quantity and budget constraints, drops the dish query only for clearly marked alternatives and waits for a selection. It still counts as incomplete. Case 5 cannot produce a valid high-value quote within ₹400. A separate sufficient-budget test exercises the double confirmation. Never claim 40/40.

## 15–18 min • Trade-offs and AI assistance

Show the group planner and the optional widget resource. Explain that the eight injected descriptions were stripped, and the automated tests check for absent description fields. Distinguish measured local cases from unknown hidden tests. Describe the local database, manual deployment dependencies, supported language patterns and limitations. Open AI_USAGE.md and add your own review notes after verifying each module.

## Practice questions

- Why can an agent make a useful suggestion but never authorize checkout by itself in Genie?
- What happens when two clients submit the same preview simultaneously?
- Why use an exact price filter before semantic ranking?
- What happens if a user says yes after a failed cart edit?
- Why does a different evaluator token show an empty cart?
- Which safety properties are guaranteed by transactions, and which rely on client behaviour?
- What would change with two server replicas or real payments?
