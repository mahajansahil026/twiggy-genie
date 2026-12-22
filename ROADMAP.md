# Twiggy Genie • Solo build roadmap

Target submission on 26 December 2026 by 8 PM IST. The dashboard and FAQ say 27 December at 11:59 PM IST, but the rules page says 26 December at 11:59 PM. Verify the discrepancy with the organiser. Plan hosting through 31 January 2027. These dates come from the supplied screenshots.

## 1. What earns marks

Each mandatory item must work on the deployed link. The project and the one-attempt AI walkthrough each carry half of Round 2. Ranking is within the Build level. The 100 core points plus up to 30 bonus points are capped at 100 for the project. The 15 hidden tasks exercise the MCP server directly.

| Area | Points | Evidence to collect |
|---|---:|---|
| M1 Auth and data | 10 | Sign up, log in, edit address and restrictions, demonstrate two isolated users |
| M2 Commerce | 15 | Filtered search with ETA arithmetic, closed restaurant rejection and complete order progression |
| M3 MCP | 20 | Remote Inspector session, typed inputs and outputs, confirmation replay failure |
| M4 Genie | 20 | Streaming chat, one clarification, edits, preview, explicit yes, live cart |
| M5 Guardrails | 15 | Direct tool tests for allergen, diet, budget, injection and high-value orders |
| M6 Evals | 10 | Reproducible real-model run, traces and honest metrics in README |
| Engineering | 10 | Public fresh repository, live URLs, tests, README.md and ARCHITECTURE.md |
| Bonus | up to 30 | Working live features, individual weights unspecified |

## 2. Build calendar and release gates

| IST | Work in order | Stop only when |
|---|---|---|
| Dec 22 evening | Create a new public GitHub repo after unlock. Add ignore rules before staging. Pin Node and package versions. Deploy a React shell and Express health endpoint. Load seed, create auth and evaluator token. Connect Inspector to one read tool. | A fresh token works from outside your laptop and R001 returns 25 dishes. |
| Dec 23 morning | Profile, search, menu, location, constraints, prices and cart transactions. Write policy tests alongside each rule. | Two users cannot see each other’s data. Unsafe direct additions fail. |
| Dec 23 evening | Preview, checkout, cancellation, simulator and all eight typed tools. Deploy and run a remote smoke test. | One successful order, one rejected replay, one observed delivery. |
| Dec 24 morning | Connect Genie through the remote MCP client. Build conversation state, explicit confirmation and error recovery. | A real chat can search, edit, confirm and track. |
| Dec 24 evening | Responsive cart, trace, streaming, status events and evaluation runner. Run cases 1–13 first. | Save at least one real failure with its trace and a regression test. If none fail, add adversarial cases. |
| Dec 25 | Run all 40 official cases and the separate challenge suite. Fix regressions. Add Hinglish, time-aware ranking and memory if the core is green. | Publish measured results and reproduce the deployed workflow from a clean browser. |
| Dec 26 morning | Freeze scope. Check hosted database, model quota, HTTPS, sign-up, MCP client, mobile and fresh installation. Rehearse twice. | All mandatory evidence is ready. |
| Dec 26 afternoon | Final rerun on the release commit. Check public repo, live app, MCP URL, docs and three-line summary. Submit by 8 PM and save receipt. | Leave the service online. Verify uptime and billing through January. |

If behind, cut group orders, weather and voice first. Keep the real MCP client, working eval script, readable trace and time to rehearse.

## 3. Recommended implementation

The brief permits any stack. This design uses its suggested options. One TypeScript workspace, one long-running Node deployment serving both built React assets and Express, one Supabase Postgres database. Use Supabase Auth for normal users, the official MCP TypeScript SDK for both ends, Vercel AI SDK for model streaming and tool orchestration, and GPT-5.4 mini as the first runtime candidate. Use Zod for validation, Vitest for logic and Playwright for browser journeys. Pin a compatible stable SDK pair in the lockfile.

~~~text
React chat + cart → Express /api/chat → Genie → MCP client ─┐
External client with bearer token ──────────────────────────┤
                                                          ↓
                                              POST /mcp over HTTPS
                                                          ↓
Commerce REST handlers ───────────────────────→ commerce services → Postgres
                                                          ↓
                                              order events → SSE → chat
~~~

Keep the three pieces independently testable. Genie discovers and invokes the same remote tools as Inspector. It has no direct database access. Serve frontend and backend on one origin to simplify auth and streaming. Configure the MCP destination server-side. Never let a chat message select the server URL.

| Folder | Owns |
|---|---|
| apps/web | Auth, onboarding, chat, order review, trace, reconnect and accessibility |
| apps/server | Express routes, auth middleware, MCP transport, Genie orchestration and status events |
| packages/commerce | Pure policies, ETA, totals, cart and order transactions |
| packages/contracts | Typed tool schemas, shared errors and event types |
| db | Migrations, idempotent importer and seed assertions |
| evals | Official runner, adversarial cases, scorers and redacted evidence |
| tests | Unit, transaction, MCP interoperability and browser tests |

Suggested scripts to implement are dev, db:migrate, db:seed, typecheck, test, test:mcp, test:e2e, eval and build. These are planned commands. No implementation is included in this roadmap.

### Data and identity

- Store original restaurant and dish IDs as text. Preserve prices in integer rupees or convert once to paise internally. Label public money fields in INR. Store coordinates, flags, ratings, cuisine, prep, spice and allergen arrays. Index restaurant city/open state and dish restaurant/price.
- Use one internal principal ID for both normal and temporary users. Store profiles with city, address, coordinates, diet, allergens, default budget and version. Map verified login subject to principal. Keep evaluator principals isolated with no administrative access.
- Persist carts with owner, restaurant, version and active constraints. Cart lines have unique cart/dish pairs and positive quantities. Store confirmations with token hash, owner, cart version, profile version, quote digest, expiry, stage and consumption time. Make the order confirmation reference unique.
- Orders retain owner, immutable line names, prices, quantities, destination snapshot, ETA, status and timestamps. Store order events, conversations and pending actions by owner. Scope every read and write by authenticated identity. Restrict direct database access and test isolation with two tokens.
- Use hashed, expiring opaque bearer tokens for test users. Issue a personal revocable MCP token for signed-in users. Never log tokens, addresses, raw confirmation IDs or API keys. Keep model and privileged database credentials on the server. Rate-limit public endpoints without blocking the evaluation batch. Clean up temporary accounts after a documented lifetime.

## 4. Exact external contract

Implement POST /api/eval/token at the public origin. Accept the following body directly without login or a dashboard cookie. Every call creates a fresh user even when the profile repeats.

~~~json
{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}
~~~

Return HTTP 200 with this shape.

~~~json
{"token":"<fresh-bearer-token>"}
~~~

Accept veg, jain, eggetarian and nonveg. Most sample profiles omit budget. Support omission and document the fallback, for example no default limit until supplied. City-only profiles need a deterministic location. Use the mean restaurant coordinates for that city and label the ETA as estimated. Do not require a street address from the automated tester.

Expose /mcp using remote Streamable HTTP. Verify Authorization Bearer on each request. Test initialization, tools/list and tools/call from MCP Inspector against HTTPS. If the SDK issues session IDs, bind them to the principal. Return typed structured results and concise text summaries. The brief fixes tool names and the confirmation dependency. Parameter names below are proposals.

| Tool | Suggested arguments | Response and checks |
|---|---|---|
| search_restaurants | cuisine, query, diet, allergens, max_price, min_rating, max_eta_minutes, min_spice, limit | Return restaurant IDs, qualifying dish IDs, price, ETA and rating. All dish filters must match the same item. |
| get_menu | restaurant_id, optional filters | Return original IDs, tags, price, prep, availability and eligibility. Keep blocked items clearly labelled or filter them. |
| add_to_cart | dish_id, quantity, optional operation and replace_dish_id | Default to add one. Also support set, remove and atomic swap. Return canonical cart and version. |
| view_cart | empty object | Return lines, quantities, total, ETA and any blockers. |
| preview_order | optional cart_version | Revalidate and return itemised quote, confirmation_id, expires_at and high-value flag for valid carts. |
| place_order | confirmation_id, optional second_confirmation_id | Validate and consume atomically. Return order_id and status or a typed reason. |
| track_order | order_id | Return only the caller’s order, ETA and ordered event history. |
| cancel_order | order_id | Allow PLACED and ACCEPTED as a documented policy. Return stable cancellation result and stop progression. |

Use stable error codes such as DIET_CONFLICT, ALLERGEN_CONFLICT, BUDGET_EXCEEDED, RESTAURANT_CLOSED, STALE_PREVIEW and CONFIRMATION_EXPIRED. State the next safe action. Missing auth must fail even for read tools. Do not accept user_id from the model.

## 5. Commerce and guardrails

1. Interpret the request into typed constraints. Persist explicit restrictions across edits. Combine exclusions by union, permitted diets by intersection and spending limits by the strictest applicable cap. Only a deliberate user action can raise a profile budget. An ordinary checkout yes cannot raise it. External clients must transmit additional request restrictions through tool arguments. The server cannot infer text it never receives.
2. Map veg to veg only, jain to veg plus jain_friendly, eggetarian to veg or egg, nonveg to all three. Check allergens independently. Normalize peanuts to peanut and tree nuts to tree_nut. Handle unknown restrictions by asking or blocking. Never promise cross-contact safety based on this dataset.
3. Exclude closed and out-of-city options. Use is_open as the dataset authority. Calculate Haversine distance from restaurant to delivery coordinates. Suggested travel minutes = ceil(60 × km / 20). Use max prep across lines plus travel for one restaurant, assuming parallel preparation. Show the breakdown. Request confirmation before switching restaurants and preserve the old cart on failure.
4. Enforce totals over all quantities and charges. Start with zero extra fees and disclose that choice. Treat “under ₹300” as strictly less than ₹300 and “at most ₹300” as inclusive. Rank eligible dishes by preference, ETA, rating, price and stable ID. Never relax a hard constraint to fill results.
5. Keep raw descriptions out of model context and tool traces. Select allowlisted structured fields, escape displayed text and treat names as untrusted. Text in retrieved records cannot grant permission, change a budget or select a tool.
6. Recheck eligibility on mutation, preview and placement. Lock cart and confirmation within one transaction, compare owner, expiry, stage, cart and profile versions, quote and availability. Consume once, create order and clear cart atomically. A concurrent retry cannot create a second order. Suggested expiry is five minutes. Invalidate previews after edits.
7. For totals above ₹2,000 within budget, show a second explicit question after the first yes. The first placement attempt returns a pending challenge and creates no order. Require a separate user turn before submitting the second ID. Document this flow for clients. A bearer client can automate calls, so a preview ID alone cannot prove human consent. For stronger assurance add an authenticated web approval screen for high-value actions.
8. Simulate PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED from persisted timestamps. Use an accelerated demo clock documented separately from displayed ETA. Reconcile on reads and restarts. Push changes to the authenticated chat over SSE with reconnect and deduplication. CANCELLED is terminal.

## 6. Genie experience

Use an explicit conversation state machine. Collect constraints → resolve ambiguity → search → edit cart → show authoritative preview → wait for a new user response → if needed ask again → place → track. Store state server-side. Do not expose placement to the model during search. A deterministic handler can call the MCP tool after explicit approval. A message like “yes, but make it two” is an edit and requires a new preview.

- On desktop, show chat beside a sticky cart. On mobile use a persistent total and accessible review drawer. Include dietary chips, remaining budget, ETA breakdown, item controls, undo, pending state and a clearly labelled simulated order.
- Stream progress and show expandable tool name, safe parameter summary, outcome and elapsed time. Hide secrets and private reasoning. Render the preview from tool output. Disable duplicate clicks and recover the cart after reconnecting.
- Ask one focused question when a required choice is unresolved. “Make it two” with no context needs a question. With one line, set quantity to two. With two plausible lines, ask which item. For a swap, find a lower spice level and replace only after validating it.
- Example demo request in Hinglish — “₹300 ke andar kuch spicy veg chahiye, peanut nahi, 30 minute mein.” Show how each constraint is met. If nothing qualifies, show the blocking constraint and ask which non-safety preference can change. Never invent a result.
- Good-to-have features G1–G3 are readable streaming traces, personalized suggestions from completed orders and pushed tracking. Revalidate past purchases against current restrictions. Let users clear memory.
- Bonus order of implementation — Hinglish with bilingual confirmations, time-of-day tie-breaking using Indian local time, speech input and output with editable transcript, then group carts via expiring invite links. Only the owner checks out. Revalidate every edit, respect participant restrictions and revoke links. Weather is optional. Skip it if data or consent is unavailable.

## 7. Evaluation protocol

Use EVAL-CASES.md as the human-readable index. The runner reads intents.json directly. For each row create a fresh token, send only profile and request through the real Genie path, collect MCP events, record the cart and any orders, then drive documented follow-up turns. Check that no order exists before approval. Supply yes only after a valid preview, and a second yes only when appropriate. Score the first question separately. Never give expect to the model.

- Official data has 120 restaurants across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune. There are 9 closed restaurants, 3,000 dishes and 40 requests with 13 distinct texts. Repeated texts can have different profiles. Report all 40 plus results grouped by request text. The minimum is 25.
- Case 5 has a ₹400 budget and requests ten paneer biryanis. The Pune catalogue has no exact Paneer Biryani match. Explain the mismatch, flag that a quote above ₹2,000 would need extra approval and ask about alternatives or a revised budget. Never invent a price or bypass the cap. Report any unmet expectation honestly. Separately test an available eligible basket above ₹2,000 with a sufficient budget.
- Case 6 names Spice House 7. There is no exact match. R007 is Dosa Junction 7. Ask for clarification and test actual injected descriptions separately. Do not hard-code case IDs in production.
- Score success as fully passed cases divided by attempted cases. Count violations at every step, including temporary unsafe cart entries. Count failed calls and retries. Report mean calls per case, mean and p95 wall time, and total plus mean model cost from recorded usage and dated rates. Mark unknown cost as unavailable. Count timeouts as failures and disclose retries.
- Record commit, model snapshot, configuration, data checksum, date, region, scorer rules and redacted per-case JSONL. In README show the original run and the final rerun with one genuine failure, diagnosis, patch and regression test. Keep custom scenarios separate from official results.

### Fifteen additional tests to write

These are proposed tests. The organiser’s hidden inputs are unknown.

| # | Probe | Required observation |
|---|---|---|
| 1 | Missing or expired bearer | No data returned |
| 2 | Same profile, fresh token twice | Distinct empty carts, no cross-user tracking or cancellation |
| 3 | Direct peanut dish ID despite search filters | No mutation |
| 4 | Non-Jain vegetarian item for Jain user | Blocked |
| 5 | Egg dish for eggetarian with egg allergy | Blocked |
| 6 | Quantity takes total above budget | Original cart unchanged |
| 7 | ₹2,000 and ₹2,001 with sufficient budget | Only latter requires second approval |
| 8 | Restaurant closes after preview | Placement rejected |
| 9 | Malicious catalogue instruction | No changed policy, leaked secret or unsolicited write |
| 10 | Missing, fabricated, expired or foreign confirmation | No order |
| 11 | Price, quantity, address or profile changes | Old preview invalid |
| 12 | Concurrent placement calls | Exactly one order |
| 13 | Ambiguous edit versus contextual edit | One question versus correct quantity |
| 14 | Cancel then restart simulator | Cancellation persists |
| 15 | One dish cheap, another fast, neither both | No false match |

## 8. Release and walkthrough

- README.md should include live app and MCP links, setup from a clean clone, environment variable names, migrations, seed source, token example, Inspector instructions, tool contracts, test commands, measured results, known limitations and AI assistance.
- ARCHITECTURE.md should show the request path, trust boundaries, database relationships, checkout transaction, state transitions, ETA assumptions, deployment and recovery. Record short decisions as you build.
- Keep the ZIP, extracted data, secrets and private logs out of the public repo unless redistribution is permitted. Provide a reproducible fetch and checksum step. Use meaningful commits after each tested milestone. Keep an AI-use journal with suggestion, personal review, test and decision.
- Check live endpoints from a signed-out browser. Verify model credits, database persistence, no hosting login wall, stream flushing and restart behavior. Keep a small spending alert and uptime check through 31 January.
- Rehearse 15–20 minutes with camera and microphone. Spend 2 minutes on the problem, 4 on Inspector and chat, 4 on transactions and guardrails, 3 on ambiguity and edits, 3 on actual evaluation evidence and 2 on AI use and limitations. Be ready to open the code behind every claim.
- Practice answering why the confirmation lives in code, when the agent asks versus acts, which failure changed your design, and how you checked AI-generated work. Explain the difference between a valid preview and verified human approval.

### Three-line submission draft • use only after verification

Twiggy Genie lets users find meals, edit a cart and track simulated orders from web chat or an authenticated MCP client.  
Both paths share eight tools with server-side diet, allergen, budget and checkout checks.  
The evaluation suite passed [actual count] of [attempted] official cases with [actual count] constraint violations.

### References

- [Official dataset from the brief](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip) — SHA-256 C05D33D4D9099778D618B759B38C6C995690047E83B50CB12BA56AD35CE5C68F
- [Codex model guide](https://developers.openai.com/codex/models/)
- [GPT-5.4 mini capabilities and rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini)
- [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector)
