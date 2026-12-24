# Twiggy Genie

[Live app](https://twiggy-genie-production-53b1cfae.up.railway.app) · [MCP endpoint](https://twiggy-genie-production-53b1cfae.up.railway.app/mcp) · [Health](https://twiggy-genie-production-53b1cfae.up.railway.app/health) · [Railway evaluation](reports/railway/results.json)

A simulated food-ordering assistant for six Indian cities. Use the React chat or an authenticated MCP client. All orders stay in the simulation. There is no payment or delivery integration.

## Phase 11 · Final verification

[Submission and walkthrough checklist](PHASE11.md) · [Availability history](https://github.com/mahajansahil026/twiggy-genie/actions/workflows/availability.yml)

Use **Try the demo** with the default ₹500 limit. Send **Order dosa**, **Is that under 250?**, then **How much for two of the same?** The first question compares the existing price with a hypothetical limit. The second quotes two portions. Check the single read-only tool call and unchanged basket. **Yes, but only if it is under 250** instead applies a strict ₹249 maximum and prevents checkout. Clear the cart before testing **Order paneer** followed by **Please, I need dairy-free food**. The restriction invalidates the earlier approval even if delivered after a conversational prefix.

For the final fixes, start with a ₹1,000 budget and **Order dosa**. Ask **Is that under 250 rupees, including delivery?** and **How much more would a second dosa cost?** The ₹272 item stays in the cart. The quote shows ₹272 extra and ₹544 total. Send **Make it two**, then **Just kidding, go back to one**. Check the new ₹272 preview. Send **250 is my hard stop**. This inclusive limit blocks the order by ₹22.

Run `npm run test:phase11` on the sandbox for 11 read-only quote checks, budget boundaries, quantity corrections, refusal, conditional consent, exclusions, stale approval rejection and a browsing control. The earlier evaluations below retain their measured versions. The running revision is shown separately.

## Phase 10 · Try a question, an edit and a constraint

[15-minute interview walkthrough](PHASE10-WALKTHROUGH.md) · [Tests and outcomes](reports/phase10/summary.json) · [Measured application](https://github.com/mahajansahil026/twiggy-genie/tree/f6b56cb7823b559696ca6579134ffa189937a092)

1. Start a fresh Bengaluru demo, set the budget to ₹1,000 and send **Order dosa**. Expand **How this order was checked**.
2. Ask **How much for two?**. Check that **What if?** shows ₹544 while the cart stays at ₹272. The estimate calls only `view_cart`.
3. Send **Add two more, so three in total** and then **Actually, make that three. Wait, just two.** Expect ₹816 and then ₹544. Each change needs a new review.
4. Send **I can only spend 250 rupees**, then **Review** and **yes**. The order stays paused. Clear before trying a different meal.
5. Try **Find dosa**, vote **Favourite** or **Less often**, then ask **Recommend for me**. Edit or reset rankings in Profile. Votes group size variants by base dish name. The reset excludes past orders from subsequent recommendations and usual-order lookup. It keeps receipts.

The [200 conversations](phase10-cases.json) were authored with AI, including 40 reserved until after initial changes. The [development baseline](reports/phase10/baseline.json) was 108/160. The [first reserved run](reports/phase10/first-reserved.json) was 39/40. A personal dairy disclosure was mistaken for a search. After correction the [Railway replay](reports/phase10/outcomes.json) passed 160/160 and 40/40 over 612 turns, with no flagged violations, unauthorized orders or unexpected edits. In the first hosted run, 40 of 200 setup checks failed because of one hard-coded paneer price. The evaluator now verifies that a single paneer line actually lists dairy and that its line price matches the basket total.

On the replay, per-turn median and p95 were 437 and 745 ms for development and 586 and 952 ms for reserved. The ambiguity group passed 20/20. The replays used 1,344 tool calls, with zero observed inference errors and $0 external inference cost. Hosting is billed separately. These are synthetic regression results. They do not estimate performance on unseen speakers. An initial hosted load attempt lost its network connection during the four-user wave. [The completed retry](reports/phase10/load.json) handled 14/14 flows with a p95 of 763 ms at eight users. The small sample cannot predict sustained capacity.

Run `npm run test:phase10`, `npm run browser:phase10`, `npm run eval:phase10` and `npm run eval:phase10 -- --final` after sandbox setup. Set BASE for the browser. Reports go to REPORT_DIR or data/phase10. See [the walkthrough](PHASE10-WALKTHROUGH.md) for exact Windows commands and failure interpretation.

## Phase 9 · Conditional approval and group meals

[15-minute walkthrough](PHASE9-WALKTHROUGH.md) · [Four regression tests](phase9-regression.ts) · [500 generated scenarios](reports/phase9/summary.json) · [Group and context checks](context-test.ts)

- **Verify a hold.** In a fresh Bengaluru demo, say **Order paneer** and then **I need to skip dairy**. Reload and try **Review**. Clear the cart before the next exercise.
- **Edit and confirm.** With a ₹1,000 profile, say **Order dosa**, **One more please** and **Yes, but only if the total is below 250**. The ₹544 basket exceeds the new ₹249 cap. Checkout pauses.
- **Compare group meals.** Use **Group → Find one restaurant for everyone** to enter budgets, individual diets and a maximum ETA. The planner compares cost, speed and rating. It respects the host's constraints on every dish. See the walkthrough for a natural-language example and a four-person fixture.
- **Inspect decisions.** In **Eval → Activity**, view recent intent categories, decisions, blocked checkouts, model times and tool times. **Experiments** shows the generated benchmark. The earlier local baseline passed 185/500 with 80 flagged scenarios. A revised local run passed 500/500 with zero flags across 1,550 turns. These tests informed development. Review the [outcomes](reports/phase9/outcomes.json) alongside the [supplied evaluation](reports/railway/results.json).
- **Repeat the checks.** Run `npm run test:phase9`, `npm run test:context` and `npm run eval:phase9` against a fresh sandbox. Allow time for the account creation rate limit. Run `npm run browser` against the built web app. The [application CI](https://github.com/mahajansahil026/twiggy-genie/actions/runs/51568133078) checks the four regressions, group optimizer, browser and container restart. The 500-case run is separate.

## Phase 8 · Ordering across turns

[Walkthrough and test commands](PHASE8-WALKTHROUGH.md) · [Four regressions](decision-tests.ts) · [Load test](reports/railway/load.json)

1. Select **Try the demo**. Ask **Order paneer**, then **Please make sure it doesn't contain milk**. The checkout pauses. Reload and try **Review**. The restriction remains in force.
2. Compare **Order dosa under 272 in total** and **Order dosa up to 272** in separate Bengaluru vegetarian sessions. Only the second request allows the ₹272 dosa.
3. Start with an empty cart and set a ₹1,000 profile budget. Ask **Order dosa under 900 without peanuts**, then **Make that three, actually just two**. Try **Replace one with idli** and **option 1**. Look for one dosa, one idli and a new preview before checkout.
4. Open **Eval → Experiments**. The 200 generated cases improved from [125 passes](reports/phase8/baseline.json) to [200 locally](reports/phase8/local.json) after tuning. They exercise seven groups, including indirect exclusions and ambiguous approval. The separate [Amazon MASSIVE Hindi test](reports/phase8/hindi-test.json) scored 47/57 on order versus enquiry. Six abstentions count as misses. Review [method and attribution](PHASE8-WALKTHROUGH.md#answers-to-likely-follow-ups) before interpreting the results.

## Phase 7 • Intent, edits and checkout

[Rehearse the eight changes](PHASE7-WALKTHROUGH.md) and try **Order paneer** followed by **Hang on, no dairy for me**. Reload the page. Checkout must remain paused. Reset the cart before trying a separate order. Expand the chat tool trace to see which phrases, constraints and models shaped a search.

- The original [35 conversation checks](reports/phase7/baseline.json) went from 5 to 35 passes. [Five additional probes](reports/phase7/candidate.json) bring that local suite to 40/40. The competition tasks are a separate suite.
- On [SLURP English takeaway requests](https://github.com/pswietojanski/slurp), order versus enquiry classification rose from [30/54](reports/phase7/initial-holdout.json) to [47/54](reports/phase7/holdout.json), including two abstentions counted as misses. This measures one decision in the interpreter. The training script uses 255 training examples and selects regularization by loss on 44 development examples. The [development report](reports/phase7/development.json) covers the linear classifier alone.
- After model setup, run `npm run train:intent` to regenerate the committed weights, then `npm run test:holdout` to measure them. Against an isolated sandbox run `npm run test:phase7`, `npm run test:desktop` and, after `npm run inspector:install`, `npm run test:inspector:journey`. For a Claude Desktop or Cursor demo, `npm run --silent desktop:config` prints a local configuration fragment. Use the [setup and sample conversation](PHASE7-WALKTHROUGH.md#7-test-an-external-client). Never commit your machine-specific config.

## Agent evaluation and personal recommendations

Start with the [eight-step interview guide](AI-ENGINEERING.md). Ask **What are the white steamed rounds served in lentil broth?** Choose a suggested dish and check availability. Open **Eval → Activity** for this session's timings and decisions. **Eval → Experiments** compares the first revision with a tuned rerun, model choices and concurrent checkouts. The [raw measurements](reports/research) include synthetic prompts that were used in development. Treat those results as regression coverage.

After a personal simulated order reaches Delivered, choose **Recommend for me** or type that phrase. Each eligible pick has an explanation. A fresh account shows general matches. Group and split orders do not inform preferences.

Run `npm run test:resilience` after installing the local models and dataset. Run `npm run test:blind` and `npm run test:load` against the isolated sandbox on port 4318. Both create simulation accounts. `npm run compare:models` installs optional [FLAN-T5 Base](https://huggingface.co/Xenova/flan-t5-base) weights and runs both decoders locally. New measurements go in `data/research/` by default. The public report endpoint only serves saved results.

## Three checks to try before checkout

| In the Bengaluru demo | What to look for |
|---|---|
| **I'm allergic to milk** → reload → **Order paneer** | The empty basket retains the order restriction. Paneer is excluded. Use **Reset order limits** for a fresh order. |
| **Order paneer under ₹500** → **I’m dairy intolerant** → **Find a replacement** | The old dish stays in place while you compare validated alternatives. Select a swap, check the new total and approve separately. |
| **Order dosa** → **yes?** → **yes** | The question cancels the preview. Both attempts leave the basket unplaced. Review again to authorize a purchase. |

**Replace paneer with dosa** searches by the requested replacement. If no eligible match exists at the current restaurant, Genie can show a venue change for one personal line. The user explicitly chooses the replacement. Shared and multi-line carts stay at their original venue.

Run `npm run test:checkout` against the same `BASE` as the other tests for 20 consent, restriction and swap scenarios. The Eval panel identifies the measured revision. A deployment containing only refreshed reports can have a different commit ID from the measured application.

## Change an order safely

Try **Order paneer under 500** in the Bengaluru demo, then **Wait, I have a milk intolerance**. The cart marks the conflicting dish and disables review. Reload the page to see that the hold persists. Remove the dish, find a replacement, review and approve it. **Clear cart** or **Reset order limits** ends these temporary limits. Edit your profile to save ongoing restrictions.

Try **two dosas or one idli from Sweet Corner 85 under 600** with a ₹600 profile budget. Pick **idli** and check that the restaurant, quantity and budget still match. Say **remove the idli** to remove one uniquely named line. Genie asks for a more specific name when several lines match.

For a change to the active order, MCP clients should send `add_to_cart` with `{"operation":"restrict","allergens":["dairy"],"expected_version":3}` using the actual version from `view_cart`. Send `unverified_exclusion: true` if an exclusion cannot be mapped to catalogue tags. Check `hold` before review. The server rejects stale confirmations, including after a compatible restriction.

Run `npm run test:updates` against the test server for 17 scenarios, including shared carts and MCP approvals. `npm run browser` covers page reloads and the MCP Apps card. These checks use the simulated catalogue and its declared tags. They cannot verify real ingredients or kitchen cross-contact.

## Understanding a request

Try **I am craving steamed rice cakes with lentil soup**. MiniLM suggests **idli sambar**. Choose the suggested name to check local availability. Select a listing to review. **Order masla dosaa under 300** demonstrates spelling correction.

Try **two idlis and one masala dosa under ₹950** in an empty Bengaluru vegetarian cart with a profile budget of ₹950. Choose **Both together**. Each card shows a single restaurant, two separate quantities, the combined price and the later ETA. Select a plan and review before saying **yes**. A ₹500 profile still caps the plan at ₹500.

### Why the sample score is 35/40

The five incomplete requests have zero matching listings in their original cities, including closed venues. The [diagnostic run](reports/feasibility.json) compares CSV with JSON and tests five explicit alternatives and five independent positive controls. The original evaluator and sample inputs are unchanged.

| Request | Obstacle | Separate control |
|---|---|---|
| 5 · Ten paneer biryanis in Pune | No listing. Ten of even the cheapest eligible item cost ₹920. The ₹400 profile also prevents a checkout over ₹2,000. | Hyderabad, ₹5,000 budget. Two approvals. |
| 15 and 29 · Chicken biryani for two | No matching listings in Delhi or Pune. | Mumbai and Chennai with the same quantity and diet. |
| 20 and 34 · Vegetarian dessert under ₹150 without tree nuts | Mumbai and Hyderabad have no dessert listings. The cheapest eligible alternative in Hyderabad costs ₹184. | Bengaluru and Delhi with the same price, diet and exclusions. |

Run `npm run test:understanding` for 30 language and cart checks and `npm run test:feasibility` for the five cases. These use the same `BASE` as the evaluator. Their outputs default to `data/diagnostics/`. The diagnostic script explicitly selects alternatives. Genie never moves a user to a test city or changes their profile.

## Phase 6 • Try the final build

[Step-by-step rehearsal](PHASE6-WALKTHROUGH.md) · [Final submission](SUBMISSION.md) · [Public availability](https://github.com/mahajansahil026/twiggy-genie/actions/workflows/availability.yml) · [24 additional tests](phase6.ts)

1. Choose **Try the demo**. Ask **order dosa under ₹300, within 30 min, no peanuts**. At ₹272 the current order has ₹27 left, even though the profile budget is ₹500. Web chat and the MCP cart card read the same calculation. Split meal headroom also accounts for the reserved second checkout.
2. Say **make it two**. The cart keeps the permitted quantity. Review the order and explicitly approve it. After delivery, **find my usual** searches for the exact first dish of the latest eligible personal receipt. The result still needs a selection and a fresh preview. The corresponding MCP call is `search_restaurants` with `{"usual":true}`.
3. Try **डोसा तीन सौ रुपये तक बिना मूंगफली** in a fresh cart. Other supported inputs include **within 15m**, **in a quarter of an hour**, and **I cannot eat peanuts or sesame**. The last example asks for a different request because sesame is unverified.

Run `npm run test:phase6` against the sandbox. The extended lifecycle test observes separate personal and shared orders. Run `npm run check:live` to verify the public frontend, database health, model configuration and recorded evaluation without placing an order. [GitHub Actions](.github/workflows/availability.yml) requests four read-only samples daily at approximately 05:47, 11:47, 17:47 and 23:47 IST through 31 January 2027. A successful sample cannot establish continuous uptime. The Eval panel labels the recorded benchmark separately from the current deployment.

## Phase 5 • Release review

[18-minute walkthrough](PHASE5-WALKTHROUGH.md) · [Submission checklist](SUBMISSION.md) · [Architecture](ARCHITECTURE.md) · [AI usage](AI_USAGE.md) · [Build and tests](https://github.com/mahajansahil026/twiggy-genie/actions)

Open **Try the demo** in a private window. Ask **Order dosa or pizza under ₹120, no peanuts**, then **Dosa please**. The cheapest eligible dosa costs ₹272. The assistant keeps the ₹119 maximum, explains the shortfall and offers labelled alternatives. Say **no** to decline. Try **order dosa under ₹500 without peanuts** to see the tool trace and a review before approval.

[30 new regression cases](phase5.ts) exercise mixed exclusions, quantity conflicts, budget wording, clarification, restaurant filters and checkout consent. All 30 passed on Railway. The same suite passed 4 of 30 on the previous local build. These cases deliberately target known problems. The organizers' private tests are unavailable.

### Phase 10 Railway measurements

| Run | Exact passes | Detected violations | Tool calls per case | Mean | p95 | External inference cost |
|---|---:|---:|---:|---:|---:|---:|
| [Supplied tasks](reports/railway/results.json) | 35/40 | 0 | 3.3 | 811.10 ms | 1,466 ms | $0 |
| [Three repeat trials](reports/railway/repeated.json) | 105/120 | 0 | 3.3 | 1,035.63 ms | 1,990 ms | $0 |

The [tested code](https://github.com/mahajansahil026/twiggy-genie/commit/f6b56cb7823b559696ca6579134ffa189937a092) ran on Railway with PostgreSQL, FLAN-T5 and MiniLM. All three trials reproduced the same exact successes. The repeats recorded zero inference failures and all nine separately accepted alternative purchases succeeded. The first run overlapped other checks. Wall times include networking and state reads. Hosting and database costs are separate.

- [Phase 9 synthetic benchmark](reports/phase9/summary.json) on Railway · 500/500 scenarios across 1550 turns, 0 flagged outcomes. A pass checks the requested operation and expected state. The benchmark uses repeated templates.
- [20/20 checkout checks](reports/railway/checkout.json), [17/17 updates](reports/railway/updates.json), [30/30 language cases](reports/railway/understanding.json) and [76/76 challenges](reports/railway/challenges.json).
- [Five unavailable requests](reports/railway/feasibility.json) checked independently against the CSV and JSON, with separate alternatives and positive controls.
- At eight concurrent customers, the [first wave](reports/phase9/load.json) had a client p95 of 1589 ms with 0/24 fallback turns. The [repeat wave](reports/phase9/load-warm.json) had a p95 of 629 ms with 0/24 fallback turns. The [Phase 8 reference](reports/railway/load.json) measured 1,285 ms. Each wave is small. Load, networking and cache state affect these timings.
- [Previous Railway release](https://github.com/mahajansahil026/twiggy-genie/tree/43c9fa0b5a30de3cbec46a3c0d16a406d51994b0/reports/railway) contains the earlier benchmarks. The 200-case Phase 8 results and the associated load test retain their earlier measured revision.

To reproduce these measurements, run `npm run eval`, `npm run reliability`, `npm run eval:phase9` and `npm run test:load` separately against the sandbox or set `BASE` to your application origin. See [verification](#verification) for setup. Use `REPORT_DIR=data/rehearsal` to keep new measurements separate from archived results.

## Phase 4 • Try the new flows

[17-minute interview rehearsal](PHASE4-WALKTHROUGH.md) · [Conversation tests](phase4.ts) · [Latest automated build](https://github.com/mahajansahil026/twiggy-genie/actions)

- Choose **Try the demo**. Ask **Find dosa under ₹500 without peanuts** and then **Which would be easiest on my wallet?** Check the MiniLM preference signal in AI details. Try **Fastest**, **Compare 1 and 2**, **More options** and **option 2**. Only a preview followed by explicit approval can place an order.
- Choose हिंदी in the composer. Type **डोसा या पिज्जा ₹५०० तक बिना मूंगफली**. Answer **डोसा**, then **पहला**. On compatible browsers, allow the microphone and edit dictated words before sending. Audio processing follows the browser's speech service. Some messages and controls remain in English.
- Create a Group invite. Open it in a separate browser session, set a guest name and add a portion. Each guest has a subtotal. Reviewing a cart locks changes from guests. Reopening it requires a fresh preview.
- The web build packages DM Sans, Fraunces, and original generated food photos. The photos illustrate broad categories. All actual menu facts come from the competition dataset.

Run `npm run test:phase4` against the model-enabled sandbox to check guest isolation, concurrent additions, stale confirmations, English and Hindi ordering, comparison math, and semantic sorting. The browser suite tests editable speech with simulated browser events. The original Phase 3 measurements remain below for comparison.

## Phase 3 • Run the live demo

[Walkthrough and release checks](PHASE3-WALKTHROUGH.md) · [Architecture](ARCHITECTURE.md) · [AI usage](AI_USAGE.md) · [CI](https://github.com/mahajansahil026/twiggy-genie/actions)

Use a fresh demo account and enter **I would like masala dosa under 500 rupees**. Expand **AI details**. FLAN-T5 extracts a phrase, then MiniLM ranks eligible dishes. Select **option 1**, review the price, and confirm only when ready. Use simulated data. The production service runs on Railway with a claimed Neon database in Singapore. Allow extra time for the first request after idle sleep.

## Try Phase 2

Select **Meal for two** for lowest-price, fastest and top-rated meal comparisons. In the default demo, the lowest-price plan is ₹384 combined. Select Review plan 1, approve only the main, then review dessert and approve or decline it independently. A main and side use one restaurant. These are simulated purchases.

Ask **dosa within 10 minutes** and expand **Why no match?**. Select the suggested time to rerun with one changed constraint. Try **Jain pizza under ₹150** and say **no** to decline alternatives. See [Phase 2 walkthrough](PHASE2-WALKTHROUGH.md) for the algorithms, metrics and example interview answers.

## Run locally

Use Node 24 or 26, npm and internet access for initial dependency, model and catalogue downloads. On Windows PowerShell use npm.cmd if script execution is disabled.

~~~sh
npm ci --ignore-scripts
npm run model
npm run build
npm start
~~~

Open http://127.0.0.1:4317 and choose **Try the demo** for a fresh account. The demo starts with Bengaluru, vegetarian and ₹500. For a reusable login, create an account with a test email and a password of at least eight characters. No shared password is needed.

Ask “Order something spicy under 300 in 30 minutes, no peanuts”. Try “make it two”, “review”, “yes” and “track order”. Use Orders to cancel before preparation. Use Profile to edit dietary settings. If an existing cart blocks a change, clear it first.

The first launch imports the [competition ZIP](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip) and keeps local PostgreSQL state under data/pg. The model setup verifies [quantized MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2) and [FLAN-T5 Small](https://huggingface.co/Xenova/flan-t5-small). Both run on the server CPU. Without model files the ranker falls back to keyword scoring over eligible dishes. To enable optional remote intent extraction, copy .env.example to .env and set OPENAI_API_KEY privately. That sends message text to the model provider and can incur charges. The local mode supports common English, Hinglish and Hindi ordering phrases.

## MCP client setup

The deployed endpoint is https://twiggy-genie-production-53b1cfae.up.railway.app/mcp. The local equivalent is http://127.0.0.1:4317/mcp. Choose Streamable HTTP in Inspector. In the web app select Connect and generate a token to share your existing cart. Alternatively create an isolated test account with the following request.

~~~sh
curl -X POST https://twiggy-genie-production-53b1cfae.up.railway.app/api/eval/token -H "Content-Type: application/json" -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
~~~

The JSON response has one token field. Send Authorization: Bearer <token> on every MCP request. Tokens expire after seven days. Never commit them. A profile without a budget defaults to ₹5,000. Diet values are veg, jain, eggetarian and nonveg. Use the Inspector proxy if connecting from a browser. The app checks the request origin.

| Tool | Example input |
|---|---|
| search_restaurants | {"query":"dosa","min_spice":4,"max_price":299,"max_eta_minutes":30} |
| get_menu | {"restaurant_id":"R085"} |
| add_to_cart | {"dish_id":"D2114","quantity":1} |
| view_cart | {} |
| preview_order | {} |
| place_order | {"confirmation_id":"from preview"} |
| track_order | {"order_id":"from placement"} |
| cancel_order | {"order_id":"from placement"} |

Search returns qualifying dishes with restaurant details. Request-only constraints must accompany additions. Mutations also support set, remove, clear and swap. Preview expires in five minutes. For a basket above ₹2,000 the first approved placement returns SECOND_APPROVAL_REQUIRED. Ask again and send both confirmation_id and second_confirmation_id. The matching commerce REST path is POST /api/tools/{tool_name} with the same bearer and body. GET /api/events streams account updates.

### Meal and recovery extensions

The server still exposes eight tools. For a meal use search_restaurants with {"meal":"main_dessert","quantity":2,"max_price":500}. Use meal values mains, main_side or main_dessert. Query filters the main. The response has a version, a count of eligible combinations and up to three labelled meals. Every plan assumes one portion per diner per course. An empty cart is required.

Send add_to_cart with operation meal, the meal type, the first line's dish_id and second line's companion_id if applicable, quantity, expected_version from search, and the same restrictions. Always call preview_order before requesting consent. A split plan returns the combined amount and a separate first checkout. After the first order is approved and placed, operation continue_meal stages dessert only on request. Use dismiss_meal to discard it. Obtain a fresh preview and separate approval. A combined amount over ₹2,000 triggers an additional challenge on the first checkout.

Single-dish search returns breakdown with sequential filter counts. For a current-cart search pass for_cart true. A full numbered restaurant name targets that restaurant. Other queries match dish names and cuisine.

## Verification

Run `npm run test:audit` against the sandbox to isolate the [catalogue and checkout suite](audit.ts). It is also included in `npm test`. Run large account-creating suites in sequence. They share the sign-up rate limit and may pause before retrying.

- The SDK calls `get_menu` for all 120 restaurants in six cities. It compares every field in the supplied dish records, calculates travel independently and checks that the 225 entries at nine closed venues stay hidden.
- The 29 targeted checks cover swaps, mixed baskets, changed quantities, unsupported exclusions, price and time expressions, city conflicts and clarifying choices. The checks include follow-ups after failed proposals. They are separate from the 40 supplied intents.
- Try **order spicy dosa under ₹600** in a Bengaluru vegetarian profile, then **swap for something less spicy under ₹100**. The cart should remain unchanged. **Less spicy under ₹300 without peanuts within 23 minutes** offers permitted replacements. After **swap 1**, **make it two** must respect the new ₹299 cap.

The chat parser handles a bounded set of expressions. It asks for a whole-cart limit when a per-item cap is ambiguous. The optional `city` filter checks the authenticated delivery city. Change a supported delivery city in Profile. The simulator relies on the dataset's labels and cannot verify real kitchen ingredients or cross-contact.

Keep the normal app running for browser tests. In a second terminal run npm run sandbox for an isolated, in-memory instance on 4318. Wait for the listening message. Run these in another terminal.

~~~sh
npm run typecheck
npm run policy
npm test
npm run browser
npm run eval
npm run reliability
npm run challenges
~~~

Browser tests use installed Edge by default. Set BROWSER=chrome for installed Chrome. The integration and evaluation scripts use 4318, browser tests use 4317. Set BASE to target another running origin. Running tests creates simulated users and orders. The sandbox disables OpenAI. For remote model cost estimates set INPUT_USD_PER_M and OUTPUT_USD_PER_M using current uncached per-million prices. Without rates the cost is unavailable.

The `npm test` command also runs [chat regressions](refinement.ts). Run just those checks with `npm run test:refinement`. They inspect the persisted cart after quantity edits, ambiguous choices, conflicting price limits and stale approvals. Browser checks cover a fresh account, a simulated interrupted reply and edits across tabs.

## Archived Phase 3 measurements

| Run | Confirmed passes | Detected violations | Calls/case | Mean | p95 | Model API cost |
|---|---:|---:|---:|---:|---:|---:|
| Rules baseline | 35/40 | 0 | 2.30 | 422 ms | 783 ms | $0 |
| Phase 2 MiniLM + rules | 35/40 | 0 | 2.70 | 507 ms | 757 ms | $0 |
| Phase 2 repeated | 105/120 | 0 | 2.70 | 505 ms | 754 ms | $0 |
| Phase 3 · PostgreSQL 17 on loopback | 35/40 | 0 | 2.70 | 525 ms | 770 ms | $0 |
| Phase 3 · PostgreSQL 17 repeated | 105/120 | 0 | 2.70 | 524 ms | 775 ms | $0 |
| Phase 3 · server on loopback, Neon in Singapore | 35/40 | 0 | 2.70 | 3,525 ms | 5,739 ms | $0 |
| Phase 3 · public HTTPS preview and Neon | 35/40 | 0 | 2.70 | 3,997 ms | 6,783 ms | $0 |
| Railway + Neon · HTTPS | 35/40 | 0 | 2.70 | 1,323 ms | 2,091 ms | $0 |
| Railway + Neon · three trials | 105/120 | 0 | 2.70 | 1,101 ms | 1,761 ms | $0 |

The two archived Railway rows come from [revision edfff72](https://github.com/mahajansahil026/twiggy-genie/tree/edfff72b8f00816d108690394b16fcc217124026/reports/railway). Other test suites ran concurrently, so timings include shared load.

[Earlier HTTPS preview](reports/https/results.json) · [Neon run](reports/neon/results.json) · [Neon additional checks](reports/neon/challenges.json). Cost covers model API calls only. Network, compute and database resources are separate. Timings include chat turns and state checks.

All 35 passing cases passed in every trial. The repeated run had zero HTTP or runner errors. In 9 incomplete attempts with selectable alternatives, all 9 scripted follow-ups produced a matching, explicitly approved substitute order using 27 additional calls. Retry calls and latency are separate from original-task metrics. The repeated test checks consistency against a local PostgreSQL service. [Repeated report](reports/repeated.json).

[Additional checks](reports/challenges.json) cover 35 safety scenarios, 5 refusals, 10 overlapping request scenarios, 20 typed Hinglish examples and 6 meal journeys. The [initial run](reports/initial-challenges.json) preserves five failures from before the restaurant name fix. The Railway Eval panel uses the Phase 5 reports under reports/railway. Running the scripts writes reports on the machine running the scripts.

The 40 official cases contain 13 different texts. Each case gets a fresh identity. The runner sends the request through chat, selects the first eligible exact result when needed, waits for a preview and sends yes. It checks observed cart and order state after turns, including budget, diet and allergen constraints. Clarification and refusal checks use simple response heuristics. The metrics describe these scripted cases only. They cannot establish safety for every request or predict a hidden-test score. See reports/results.json and the Eval panel.

Unmet cases were 5, 15, 20, 29 and 34. Ten paneer biryanis cannot produce the requested high-value checkout on a ₹400 profile in Pune. Delhi and Pune lack open exact chicken biryani matches. Mumbai and Hyderabad have no eligible dessert under the limit. The revised agent offers alternatives where possible without silently changing the order. It does not award itself credit for these substitutions. Extra searches explain the higher average call count.

## Deployment and status

The Dockerfile starts one Node process on the platform PORT. Production requires DATABASE_URL. Railway configuration is in [.railway/railway.ts](.railway/railway.ts). Use managed PostgreSQL over TLS or a private service connection. Follow [deployment and verification](PHASE3-WALKTHROUGH.md) before submitting. Keep the database and app active until at least 31 January.

Verified the SDK, official Inspector CLI, desktop and mobile browser workflows, FLAN-T5, MiniLM, PGlite, PostgreSQL 17 and hosted Neon. Orders and cancellation persisted after restarting the app. Live tracking uses authenticated SSE on Railway. The laptop and temporary preview are no longer part of the service. The browser suite uses simulated speech events and renders the live cart in an isolated iframe using the official [MCP Apps bridge](widget-test.mjs). Physical microphone input, speaker output, integration with individual commercial assistants and the optional OpenAI path remain unverified.

Weather recommendations use a fixed city centre and [Open-Meteo](https://open-meteo.com/en/docs) only on request. The search works when the forecast is unavailable. Use test data and avoid real personal information.
