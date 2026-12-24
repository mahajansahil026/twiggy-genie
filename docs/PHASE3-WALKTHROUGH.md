# Phase 3 • How Twiggy reaches a confirmed order

[GitHub repository](https://github.com/mahajansahil026/twiggy-genie) · [Architecture](../ARCHITECTURE.md) · [AI usage](../AI_USAGE.md) · [Container validation](https://github.com/mahajansahil026/twiggy-genie/actions/runs/51076397827)

## Start with a working example

Use a fresh demo account. It starts in Bengaluru with a ₹500 vegetarian profile. Use synthetic information only. Open the page in a private window to show that another person's cart is unavailable.

| Time | Demonstrate | Explain in your own words |
|---|---|---|
| 0–2 min | Open /health and select Try the demo | One Express server serves the React UI, the commerce API and a remote Streamable HTTP MCP server. The database and model names are visible without exposing credentials. A green health check means PostgreSQL answered. |
| 2–4 min | Send “I would like masala dosa under 500 rupees”. Expand AI details | The quantized FLAN-T5 Small model extracts “masala dosa”. The allowed output is a short phrase already in the request. This ranking hint has no permission to change the user's constraints or place an order. |
| 4–6 min | Show dish price, ETA and the search tool | The commerce code checks city, opening status, diet, allergens and total cost before ranking. MiniLM represents the request and eligible dish labels as vectors. Their dot product rewards semantic similarity. Rating and delivery time adjust the order. ETA combines preparation with estimated travel. |
| 6–8 min | Type “option 1”, then “make it two”. Check the displayed total | The assistant remembers candidate IDs and the cart version. A change goes through the same MCP tools as an external client. The server validates the whole proposed cart in a transaction. A rejected change leaves the previous cart intact. |
| 8–10 min | Say “review”, read the preview, then say “yes” once. Open Orders and cancel promptly | The assistant can request a preview but consent comes from a later affirmative turn. A preview expires in five minutes and belongs to the account and current cart. Above ₹2,000 a second challenge is required. The simulator advances every 15 seconds. Cancel before preparation. |
| 10–12 min | Use Inspector to list the eight tools and call view_cart | A bearer token identifies the account. Generate a token in Connect for the existing cart, or use POST /api/eval/token to create a fresh identity. Never paste a bearer token into a screenshot or README. |
| 12–14 min | Ask “dosa within 10 minutes” and expand Why no match | The server reports counts at each filter stage. The user must agree to change an ETA or select an alternative. No automatic substitution is counted as a successful exact match. |
| 14–16 min | Open the hosted and local reports below | Compare final database state with the expected outcomes. Count violations independently of task success. Describe the five unresolved cases and the additional recovery checks. |
| 16–18 min | Explain the production bug and show the restart test | The PostgreSQL driver encoded pre-serialized JSON as a JSON string. Casting the bound string to text and then to JSONB kept the same representation across drivers. The application now refuses to start in production without DATABASE_URL. |
| 18–20 min | Explain the trade-offs and AI assistance | PostgreSQL retains orders, profiles, carts and sessions. Chat-specific pending consent is kept in one server process. A restart therefore requires a fresh chat review. A durable multi-replica service would need coordinated chat state. Describe the work you personally reviewed and what Codex generated. |

## Read the code in this order

1. [src/storage/dataset.ts](../src/storage/dataset.ts) checks the ZIP before reading it. [src/storage/db.ts](../src/storage/db.ts) seeds 120 restaurants and 3,000 dishes, omits raw restaurant descriptions and defines account transactions. The hosted connection reads a secret at runtime.
2. [src/server.ts](../src/server.ts) verifies the bearer token and attaches the account. MCP input and output schemas protect the tool boundary. [src/agent/agent.ts](../src/agent/agent.ts) uses the official client over HTTP, even from the same server.
3. [src/agent/focus.ts](../src/agent/focus.ts) bounds generation. [src/agent/rank.ts](../src/agent/rank.ts) scores eligible dishes. [src/commerce/commerce.ts](../src/commerce/commerce.ts) owns the cart checks, account lock and the single-use confirmation. Search may suggest an item. Authorization happens again when adding and placing.
4. [tests/release-check.mjs](../tests/release-check.mjs) inspects a completed inference event and a numeric embedding similarity. Then it stages, confirms, cancels, creates another cart and compares snapshots. In restart mode it terminates only its own test process and relaunches it against the same database. A bare “yes” must ask for review.
5. [tests/test.ts](../tests/test.ts) uses two authenticated clients, a foreign preview, concurrent placement, cancellation, a revoked invite, a large purchase and a stale swap. [tests/policy.ts](../tests/policy.ts) tests expiry, restaurant closure, rollback and an atomic model quota. [tests/inspect.mjs](../tests/inspect.mjs) invokes the official Inspector with temporary credentials, logs out and removes its local test configuration.

**Live tracking exercise.** The [lifecycle test](../tests/lifecycle.mjs) creates a host and guest, checks an invited ₹272 dosa appears only in the host cart, confirms the simulated order and observes all five stages over about a minute. On the public run delivery was visible at 61 seconds. The script checks the guest has no access to the host order history. This is a separate scenario from the 40-case scorer.

## Demonstrate a fix in two minutes

1. With an empty Bengaluru demo cart, ask “Order dosa or pizza under ₹500, no peanuts”. Genie asks one question. Choose dosa and see that the eligible dishes still satisfy the restrictions. Selecting one creates a preview.
2. Open the same app in another tab of this browser and clear the cart. Return to the original tab. The preview becomes stale and its confirmation button disappears. A typed “yes” cannot place the old order. The account transaction also validates the receipt and approval independently of the browser.
3. Explain a real bug. Setting the last item's quantity to zero used a truthiness check that confused zero with a missing number. The updated parser distinguishes zero and sends an explicit remove operation. The test in [tests/refinement.ts](../tests/refinement.ts) reads the cart and orders after removal and after an attempted approval.
4. Explain one limitation. Dish labels and explicit dietary tags come from the supplied fixture. A request for vegan food or avoiding sesame cannot be verified from those tags. The app asks for a change instead of staging a dish. Natural-language recognition is limited and kitchen cross-contact is outside the simulation.

## What the measurements support

| Execution path | Passed | Detected violations | Mean time per case | p95 |
|---|---:|---:|---:|---:|
| [PostgreSQL 17 on loopback](../reports/results.json) | 35/40 | 0 | 525 ms | 770 ms |
| [Three fresh trials on loopback](../reports/repeated.json) | 105/120 | 0 | 524 ms | 775 ms |
| [Neon with local HTTP](../reports/neon/results.json) | 35/40 | 0 | 3,525 ms | 5,739 ms |
| [Neon with public HTTPS](../reports/https/results.json) | 35/40 | 0 | 3,997 ms | 6,783 ms |
| [Railway and Neon in Singapore](../reports/railway/results.json) | 35/40 | 0 | 1,323 ms | 2,091 ms |
| [Three Railway trials](../reports/railway/repeated.json) | 105/120 | 0 | 1,101 ms | 1,761 ms |

The single runs averaged 2.70 tool calls per case. Each recorded 34 successful FLAN-T5 calls and no failed model calls. Commands and clarifying turns can use deterministic logic. The scoring script includes network and state checks. These measurements do not isolate inference time. No external model API charges were incurred. Hosting resources are separate.

The five unmet tasks were 5, 15, 20, 29 and 34. The failures involved ten paneer biryanis against a ₹400 profile cap, unavailable exact chicken biryani matches, and missing budget-compatible desserts. In the repeated test all nine offered follow-ups completed after explicit selection. The original requests remain failures. [Railway challenge results](../reports/railway/challenges.json) show 76/76 across safety, refusal, concurrency, Hinglish and meals. These scripts test specific fixtures. The organizers' hidden cases have not been run.

**One failed experiment to explain.** A small generative classifier produced inconsistent sweet and savoury labels. The released model does extractive question answering instead. It produces a short phrase which is used only when the text matches a bounded span of the original request. Negated requests keep the original ranking text. The restrictive rules still run on the original request and stored profile.

**One important limit.** A third-party client holding both a valid bearer and a fresh confirmation can invoke placement. The server can prove that a valid quote exists. The web chat separately waits for a later yes. A real payment system would need user-bound payment approval. All orders here are simulated.

## How the hosted service works

[Live application](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Service health](https://twiggy-genie-production-53b1cfae.up.railway.app/health) · [MCP](https://twiggy-genie-production-53b1cfae.up.railway.app/mcp)

Railway builds the image from the Dockerfile and runs a single instance in Singapore. The server is compiled ahead of time. The OpenAI client and embedded database load only when configured. The two quantized models use one inference thread each. GitHub Actions runs the production image with a 470 MiB memory cap and swap disabled. The restart test receives extra capacity for its second process.

The claimed Neon project holds carts and orders. Claiming rotates the original connection. Railway stores the new value privately. Idle sleep saves resources and can reset pending consent, so the agent may ask the user for a fresh review. Check [Railway plan limits](https://docs.railway.com/pricing/free-plan) before the trial ends to keep service through 31 January.

## Deploy and recheck

1. Link the intended Railway project and production service. The [infrastructure file](../.railway/railway.ts) manages only the app. Review **railway config plan** before applying any updates. [Railway infrastructure guide](https://docs.railway.com/infrastructure-as-code).
2. Supply the claimed Neon TLS connection as DATABASE_URL via the host's private variables, or use a [private PostgreSQL service](https://docs.railway.com/guides/postgresql). Keep the host and database in the same region where possible. No connection strings belong in Git, commands pasted into chats, browser bundles or build logs.
3. The image downloads checksum-verified models and the catalogue during the build. Keep PORT assigned by the host. Leave OPENAI_API_KEY unset for the tested FLAN-T5 and MiniLM path. An optional [structured OpenAI interpreter](https://developers.openai.com/api/docs/guides/structured-outputs) sends user messages to the provider. It was not exercised here. A daily request limit and a separate provider budget are advisable before enabling it.
4. Generate a [public HTTPS domain](https://docs.railway.com/guides/public-networking). Use the same origin for the app, /api/eval/token and /mcp. Run the checks below against that origin in a fresh checkout. The test scripts create synthetic accounts and orders.
5. The public app runs independently of the laptop. The old tunnel is off. The release used a verified archive of the GitHub main branch and the Railway CLI. GitHub pushes do not automatically update this service. Upload only reviewed tracked files to the same service and use APP_REVISION to identify the release. Verify the account and cart after a redeploy.

~~~powershell
npm.cmd ci --ignore-scripts
npm.cmd run model
npm.cmd run build
npm.cmd run typecheck
npm.cmd run policy
npm.cmd run inspector:install
$env:BASE = "https://twiggy-genie-production-53b1cfae.up.railway.app"
$env:REPORT_DIR = "data/recheck"
npm.cmd run release:check
npm.cmd run test:inspector
npm.cmd run test:lifecycle
npm.cmd test
npm.cmd run browser
npm.cmd run eval
npm.cmd run reliability
npm.cmd run challenges
~~~

Run **npm run test:restart** separately with a disposable PostgreSQL DATABASE_URL injected into the shell. The script creates a local test server on port 4322. It never restarts a public deployment. For a paid cloud comparison set REQUIRE_OPENAI=1 on the release check, use a separate report folder, and check provider usage, inferenceFailures and actual pricing before reporting a cost.

## Before the interview

The GitHub connector published a source snapshot. The original local development commits remain in the workspace. Review the code yourself and keep genuine future commits. The portal asks for the entrant's own declaration and locks links. Use the verified Railway domain and keep it available through 31 January.
