# Twiggy Genie • Phase 7 walkthrough

**Opening, 30 seconds.** “Genie turns a food request into a set of choices that the catalogue can actually satisfy. Language models help interpret what I mean. The same eight authenticated MCP tools serve web chat and external clients. A customer can change their mind, so every checkout needs a current review.”

Run the [live demo](https://twiggy-genie-production-53b1cfae.up.railway.app) with **Try the demo**. These are simulated orders. For the exact regression examples use a fresh vegetarian Bengaluru profile with a ₹1,000 budget. Clear the cart between examples. Allow two minutes per section and leave time for questions. Practise in your own words.

## 1. Catch restrictions after a preview

**Try** “Order paneer” → “Hang on, no dairy for me” → “Review” → “yes”. Reload before review if you have time. The old build could still place the dairy order. Now the cart stays visible with a hold and no order is created. Resolve the conflict with a checked replacement or clear the cart.

**Explain** how [src/agent/restrictions.ts](../src/agent/restrictions.ts) normalizes phrases and maps supported tags. [src/agent/followup.ts](../src/agent/followup.ts) distinguishes a new personal restriction from a proposed comparison. The authenticated restrict operation updates the order under a lock and revokes the previous approval. An unsupported exclusion pauses checkout. The catalogue cannot establish real restaurant cross-contact safety.

## 2. Interpret the whole spend

**Try** “Order dosa. My spending limit is 250.” The earlier parser missed the spending phrase and quoted ₹272. The new result explains the ₹22 gap and offers alternatives. No item should be silently substituted. Then compare “dosa under 272” and “dosa at most 272” on a fresh profile.

**Explain** [src/agent/recovery.ts](../src/agent/recovery.ts). The data uses whole rupees, so under 272 means at most 271. Multiple bounds in a turn intersect. A duration is separate. The profile, the active cart and quantity all constrain the total. A new explicit price can replace a failed search bound. It cannot override an active stricter cart limit.

## 3. Keep the count and treat corrections as proposals

**Try** “Can you get me two dosas and keep the whole thing under INR 500?” Two ₹272 dosas cost ₹544 against a ₹499 cap. Expect alternatives for two and a chance to explicitly ask for one. The previous version silently interpreted one.

**Then** start fresh. “Order dosa” → “Actually no, make that idli instead.” → “option 1”. The old parser read “no” as an ingredient exclusion. Now [src/agent/turn-policy.ts](../src/agent/turn-policy.ts) recognizes a proposed correction. The old preview expires as an actionable choice, the menu is checked, and selecting a replacement creates a fresh review. Only a later “yes” can place it. Rejecting a proposal keeps the original cart.

## 4. Explain the trained AI

Open the tool trace after “Could you bring me a pair of dosas under 600?” Show the inferred action, count, cap and tool timing. Try “What are the white steamed rounds served in lentil broth?” to demonstrate a clarification. No generated dish name should go straight to checkout.

- [tests/intent-train.ts](../tests/intent-train.ts) computes frozen MiniLM embeddings for 255 labelled English examples. Batch gradient descent learns a linear logistic classifier. Three L2 regularization choices were compared on 44 development examples. The lowest development log loss wins. Only the learned weights are needed at runtime.
- [src/agent/intent.ts](../src/agent/intent.ts) handles explicit verbs directly. Otherwise it uses the classifier. When the absolute score is below 0.4, FLAN-T5 can vote for order or enquiry. Disagreement yields uncertainty. A score is a decision margin, not a probability. If the encoder fails the decoder can still supply a label. An uncertain result cannot trigger direct staging.
- [src/agent/interpret.ts](../src/agent/interpret.ts) derives catalogue and numeric constraints. Zod checks the structured result. FLAN-T5 also helps resolve dish descriptions. A learned order label can shape a response. Staging requires an explicit supported action. Optional cloud extraction requires a separate key and is outside these local-model measurements.

## 5. Demonstrate memory boundaries

“Find dosa or idli under 250 without peanuts” → “Show me paneer”. The new list must still obey the earlier cap and exclusions. Refresh and inspect the retained limits. Explicitly reset them before a different order.

[src/commerce/commerce.ts](../src/commerce/commerce.ts) applies the account's saved restrictions. Eligible personal searches and certain choice prompts can tighten an empty cart without adding food. A failed search leaves the basket alone. Its hard filters follow the next search in the active conversation. Pending choices and previews in chat are short-lived. Loss of session state requires a fresh review. This distinction is useful when explaining a restart or two tabs.

## 6. Show evidence and an honest failure

| Check | What it measures | Result |
|---|---|---|
| [Original 35](../reports/phase7/baseline.json) and [candidate](../reports/phase7/candidate.json) | Scripted state checks against the same requests | 5/35 → 35/35, plus 5/5 extra probes |
| [Initial](../reports/phase7/initial-holdout.json) and [trained](../reports/phase7/holdout.json) | English takeaway intent only | 30/54 → 47/54, including 19/22 orders and 28/32 enquiries correct |
| [Supplied tasks](../reports/railway/results.json) | Exact outcomes | 35/40 |
| [Availability](../reports/railway/feasibility.json) | Independent catalogue check | 5 original requests with zero eligible listings |
| [Additional regression suite](../tests/blind-eval.ts) | Synthetic descriptions, edits, limits and guards | 240 cases used in development |

**Explain a failure.** Seven intent decisions missed, including two abstentions. All 54 labelled test utterances were included. The initial aggregate score motivated the training change. Development loss chose the regularizer. The [raw classifier](../reports/phase7/development.json) got 42/44 development cases right, the hybrid pipeline got 41/44. None of the 54 test texts matched a train or development takeaway text after lowercasing and removing punctuation and spaces. Model pretraining overlap is unknown. This retest cannot establish general conversational accuracy in English or Hindi.

For supplied tasks 5, 15, 20, 29 and 34 the catalogue check found zero exact local matches. Explain a case using **Eval** in the app. An accepted alternative is a separate outcome. Changing the city, loosening a price or counting a substitute as an exact pass would mislead the judge.

**Reproduce.** Follow [setup](../README.md#run-locally). Run `npm run train:intent`, `npm run test:holdout`, then against a sandbox run `npm run test:phase7`, `npm run challenges`, `npm run eval`, `npm run reliability`, `npm run test:feasibility` and `npm run test:blind`. Set REPORT_DIR to a fresh local directory to preserve the snapshots. The public tests cannot reveal the organizers' hidden tasks.

Text attribution • Emanuele Bastianelli, Andrea Vanzo, Pawel Swietojanski and Verena Rieser, [SLURP](https://github.com/pswietojanski/slurp/tree/8eb16545762be97ace75334109d73824217311f1), 2020. [Text licence](https://github.com/pswietojanski/slurp/blob/master/LICENSE.txt) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Used lowercase takeaway transcripts for classification weights and label evaluation. No audio is used.

## 7. Test an external client

Run `npm run inspector:install` once and set BASE to the origin of the app. Run `npm run test:inspector:journey` and `npm run test:desktop`. The first drives the official Inspector CLI. The second launches the stdio adapter as a separate process and also checks invalid confirmation rejection. Both use synthetic customers and script approval after checking the quote. These are protocol tests. A separate human-in-the-loop desktop demonstration is useful.

For Claude Desktop or Cursor, install the project dependencies and run `npm run --silent desktop:config`. Merge only the twiggy-demo entry under mcpServers in the client configuration and restart the client. The generated paths belong to your own computer. Remove the entry and restart to disconnect. The bridge defaults to the hosted simulation, creates a fresh profile at launch and keeps its bearer in memory. Restart it for a fresh demo.

Ask the external assistant “Using twiggy-demo, find a vegetarian dosa under ₹300 in Bengaluru, no peanuts, within 30 minutes. Check the menu and preview one. Stop before placing.” Look for search_restaurants, get_menu, add_to_cart, view_cart and preview_order. Review the actual amount. Only then say “Yes, place this simulated order and track it.” Try “Cancel that simulated order” promptly. The remaining tools are place_order, track_order and cancel_order. A third-party assistant must collect consent itself. A valid ID proves the existence of a preview to the server, not what the customer said to that assistant.

## 8. Trace the code and explain the trade-off

Follow [src/agent/agent.ts](../src/agent/agent.ts) → [src/agent/interpret.ts](../src/agent/interpret.ts) and [src/agent/intent.ts](../src/agent/intent.ts) → [src/agent/turn-policy.ts](../src/agent/turn-policy.ts) → the authenticated MCP tools → [src/agent/checkout.ts](../src/agent/checkout.ts). The order domain in [src/commerce/commerce.ts](../src/commerce/commerce.ts) checks ownership, expiry, cart version, availability, price, restrictions and extra approval above ₹2,000. A model cannot mint a valid checkout ID. A repeated, expired or stale ID fails. State changes are committed under a database lock.

**Wrap up.** “I used AI for candidate code, new phrasings and tests. I verified outcomes from cart and order state, comparison runs, model-outage tests and independent clients. The next experiment would use newly collected, consented Hindi and Hinglish conversations and measure unnecessary clarification as well as unsafe actions.” Use this only if it accurately describes your own review. Be prepared to point to one failed test and the change you personally understand.
