# Technical appendix

These details came from the earlier README. Measurements refer to the builds identified in each section. Start with the [current setup](../README.md#run-locally) and keep evaluation output under `data/` to preserve the original reports.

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

Run `npm run test:audit` against the sandbox to isolate the [catalogue and checkout suite](../tests/audit.ts). It is also included in `npm test`. Run large account-creating suites in sequence. They share the sign-up rate limit and may pause before retrying.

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

The `npm test` command also runs [chat regressions](../tests/refinement.ts). Run just those checks with `npm run test:refinement`. They inspect the persisted cart after quantity edits, ambiguous choices, conflicting price limits and stale approvals. Browser checks cover a fresh account, a simulated interrupted reply and edits across tabs.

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

[Earlier HTTPS preview](../reports/https/results.json) · [Neon run](../reports/neon/results.json) · [Neon additional checks](../reports/neon/challenges.json). Cost covers model API calls only. Network, compute and database resources are separate. Timings include chat turns and state checks.

All 35 passing cases passed in every trial. The repeated run had zero HTTP or runner errors. In 9 incomplete attempts with selectable alternatives, all 9 scripted follow-ups produced a matching, explicitly approved substitute order using 27 additional calls. Retry calls and latency are separate from original-task metrics. The repeated test checks consistency against a local PostgreSQL service. [Repeated report](../reports/repeated.json).

[Additional checks](../reports/challenges.json) cover 35 safety scenarios, 5 refusals, 10 overlapping request scenarios, 20 typed Hinglish examples and 6 meal journeys. The [initial run](../reports/initial-challenges.json) preserves five failures from before the restaurant name fix. The Railway Eval panel uses the Phase 5 reports under reports/railway. Running the scripts writes reports on the machine running the scripts.

The 40 official cases contain 13 different texts. Each case gets a fresh identity. The runner sends the request through chat, selects the first eligible exact result when needed, waits for a preview and sends yes. It checks observed cart and order state after turns, including budget, diet and allergen constraints. Clarification and refusal checks use simple response heuristics. The metrics describe these scripted cases only. They cannot establish safety for every request or predict a hidden-test score. See reports/results.json and the Eval panel.

Unmet cases were 5, 15, 20, 29 and 34. Ten paneer biryanis cannot produce the requested high-value checkout on a ₹400 profile in Pune. Delhi and Pune lack open exact chicken biryani matches. Mumbai and Hyderabad have no eligible dessert under the limit. The revised agent offers alternatives where possible without silently changing the order. It does not award itself credit for these substitutions. Extra searches explain the higher average call count.

## Deployment and status

The Dockerfile starts one Node process on the platform PORT. Production requires DATABASE_URL. Railway configuration is in [.railway/railway.ts](../.railway/railway.ts). Use managed PostgreSQL over TLS or a private service connection. Follow [deployment and verification](PHASE3-WALKTHROUGH.md) before submitting. Keep the database and app active until at least 31 January.

Verified the SDK, official Inspector CLI, desktop and mobile browser workflows, FLAN-T5, MiniLM, PGlite, PostgreSQL 17 and hosted Neon. Orders and cancellation persisted after restarting the app. Live tracking uses authenticated SSE on Railway. The laptop and temporary preview are no longer part of the service. The browser suite uses simulated speech events and renders the live cart in an isolated iframe using the official [MCP Apps bridge](../tests/widget-test.mjs). Physical microphone input, speaker output, integration with individual commercial assistants and the optional OpenAI path remain unverified.

Weather recommendations use a fixed city centre and [Open-Meteo](https://open-meteo.com/en/docs) only on request. The search works when the forecast is unavailable. Use test data and avoid real personal information.
