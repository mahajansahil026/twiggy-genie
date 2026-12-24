# Phase 2 • Explaining decisions and testing recovery

Use this six-minute section during the longer walkthrough. Try the examples yourself before the interview. These notes describe the local MiniLM + rules build and simulated orders. If a candidate changes with the data or location, use what the app actually returns.

## 1 • Show an impossible request • 45 seconds

In a fresh demo, enter **dosa within 10 minutes**. Expand **Why no match?**. Read the counts from top to bottom. Each number is the number of dishes that survived that stage. A restaurant may contribute multiple listings.

- Open [src/commerce/commerce.ts](../src/commerce/commerce.ts) at search. Genie filters the requested city and item, then checks availability, diet, allergens, preferences, total cost and ETA. It calculates the cheapest candidate before the budget check and the fastest after that check. It shows a price or ETA only when a candidate actually exists.
- Open [src/agent/recovery.ts](../src/agent/recovery.ts) at explain. The response describes the first filter where the count reached zero. This is a deterministic explanation of the search. Changing a single filter may still leave other constraints unsatisfied.
- Choose the offered ETA. In changeSearch, the next request copies the saved arguments and edits the time limit. The search runs again and nothing is put in the cart until the user chooses.

**Interview question** — Why have a model if ordinary code handles the search?

The language layer turns a request into structured constraints. Pattern matching works locally, and optional remote interpretation is available with an API key. MiniLM embeds the request and eligible dishes so the server can sort by similarity alongside rating and ETA. Price arithmetic and allergy restrictions belong to deterministic code. No raw restaurant descriptions reach the model.

## 2 • Demonstrate refusal and recovery • 45 seconds

Ask for **Jain pizza under ₹150**. The dataset has no pizza listing. Any alternative card must still satisfy Jain eligibility and the ₹149 cap. Select **No**, then type **option 1**. An old selection must no longer be usable.

In [src/agent/agent.ts](../src/agent/agent.ts), look for the candidates map, remember and the option selection. Options are scoped to a bearer session and associated with the cart version. Selecting a dish only creates a review. A new affirmative user message is required for placement. A stale external edit means Genie must search again. A different assistant can share the account cart but has its own conversation state.

**Interview question** — What if an alternative is a better fit?

An alternative changes the request. Genie labels it and waits for an explicit selection. An ordinary approval cannot select a replacement. Request-only restrictions survive supported follow-ups. A new unrelated request starts a new search. Persistent restrictions belong in Profile.

## 3 • Compare meals • 90 seconds

Refresh the page with an empty cart. Choose **Meal for two** in the Bengaluru vegetarian demo. Each diner gets one main and one dessert. The ₹500 is a combined budget. Open [src/commerce/meals.ts](../src/commerce/meals.ts) at course, validPair and planMeals.

The catalogue has no course field. Dessert cuisine defines dessert, a documented list of dishes defines sides and the remaining dishes count as mains. This is an application assumption. No restaurant in this dataset offers both a main and dessert. The planner therefore allows two restaurants for that pairing. A main with a side must come from one restaurant.

| Check | Calculation |
|---|---|
| Cost | (Price of main + price of dessert) × diners |
| Budget | Smaller of the request limit and profile budget |
| ETA | Maximum prep plus travel for one restaurant. For two restaurants compare the larger individual ETA |
| Rating | Mean of the two dish ratings |
| Ranking | Cheapest, fastest and highest rated. Merge labels when one plan wins several categories |

For the demo, two Dabelis at ₹92 and two fruit custards at ₹100 give ₹184 + ₹200 = ₹384. The remaining budget is ₹116. No taxes, fees or payments are simulated. The delivery times are estimates per order. The delay between separate approvals is unknown.

**Interview question** — Why enumerate combinations?

Every city has a small catalogue. If M is the number of eligible mains and S is the number of eligible desserts or sides, comparing them costs O(M × S). Apart from the candidate lists, the planner stores three winners, so it never needs to materialize every pair. At much larger scale, consider indexing by restaurant and price and pruning over-budget pairs. This implementation chooses one dish per course for the group, with the same number of portions for each.

## 4 • Explain two checkouts • 60 seconds

Select **Review plan 1**. Verify the first checkout is ₹184 and the displayed combined total is ₹384. Confirm once. Only the first order should exist. Choose **Review dessert**. Confirm again to create the second order. You can decline dessert without cancelling the first order.

Follow the code from the meal branch in [src/agent/agent.ts](../src/agent/agent.ts) through add_to_cart in [src/commerce/commerce.ts](../src/commerce/commerce.ts). The server checks the cart version, course pairing, city, availability, quantity, restrictions, ETA and total. It stages the companion separately if two venues are needed. When the first order succeeds, the pending dessert retains the remaining budget. It is revalidated when reviewed. Changing the profile or cart discards the pending suggestion.

For a same-restaurant **dinner for two with a main and side within ₹500**, both lines are saved in a single database transaction with one review. A failed second edit rolls back the first. For two restaurants, each confirmed order is independently committed. The second may become unavailable after the first is placed.

**Interview question** — Is the high-value check different from separate restaurant approval?

Yes. The combined plan above ₹2,000 triggers an extra challenge at first checkout. The second restaurant still needs its own review. A second order above ₹2,000 gets its own challenge.

## 5 • Show a real bug and fix • 60 seconds

Open [initial challenge results](../reports/initial-challenges.json). Four Hinglish examples and the strict budget test failed. A request for dosa could match a restaurant named Dosa Junction even though the dish was a dessert. The repair searches dish names and cuisine separately from exact numbered restaurant names. Show the regression in [tests/challenges.ts](../tests/challenges.ts) and the [latest results](../reports/challenges.json).

A second bug affected 430 records with spice level zero. A default minimum of one excluded them. I would demonstrate D2102 at R085 using max_spice zero. The corrected minimum is zero and the upper-bound check preserves an explicit zero. That change brought the cheapest demo plan down from ₹432 to ₹384.

## 6 • Defend the metrics • 60 seconds

Open **Eval** in the app. Explain three different questions.

1. Did the original request satisfy the local scorer? [tests/eval.ts](../tests/eval.ts) uses fresh accounts, checks the persisted cart and orders after each turn and compares the approved basket with the final receipt. It includes simple heuristics for clarification and refusal. The 40 cases include repeated texts with different profiles.
2. Did the same case pass on all three fresh runs? The repeated report lists every attempt. Deterministic local inference makes this a repeatability check, not a measure of cloud-model randomness.
3. When the exact request failed and alternatives were available, could a scripted user select one and approve a compliant order? Those extra calls and successes are recorded separately. This is a scripted test, not evidence that real customers would accept the replacements.

The five incomplete cases are 5, 15, 20, 29 and 34. Case 5 has ₹400 for ten paneer biryanis in Pune. There is no exact listing, and even the cheapest eligible ten-portion alternative exceeds the budget. A separate synthetic test exercises high-value approval. Cases 15 and 29 have no local chicken biryani match. Cases 20 and 34 have no qualifying dessert. Cases 15, 20 and 29 offer in-budget substitutes. Never add those recoveries to the original pass rate.

## Evidence to have ready

- [tests/policy.ts](../tests/policy.ts) tests the ₹2,000 and ₹2,001 boundary, rollback, expiry, venue closure and 16 optimizer fixtures.
- [tests/test.ts](../tests/test.ts) exercises the eight official MCP tools with distinct users and competing checkouts.
- [tests/browser.mjs](../tests/browser.mjs) checks the actual React experience at 1280 and 390 pixels, including the two approvals and the refusal.
- [tests/eval-client.ts](../tests/eval-client.ts) reads persisted state through /api/me. It independently checks the catalogue, quantity, totals, diet and allergens. It cannot see transient changes between turns.
- [AI_USAGE.md](../AI_USAGE.md) records Codex assistance. Add only the work you personally reviewed or performed when describing your role.
