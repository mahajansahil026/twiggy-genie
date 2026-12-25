# Twiggy Genie

Order a simulated meal in chat or through an MCP assistant. Search 3,000 dishes at 120 restaurants across six Indian cities, change a cart and follow delivery updates. No payment is taken and no restaurant receives an order.

[Try the app](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Feature checklist](#feature-checklist) · [Results](#main-results) · [Architecture](ARCHITECTURE.md) · [AI usage](AI_USAGE.md) · [Code layout](docs/layout.md)

## Try one order

Choose **Try the demo** for a fresh vegetarian account in Bengaluru with a ₹500 budget. No password is required. To test login across visits, sign up with a test email and a password of at least eight characters. Use test data only.

1. Send **Order dosa**. Check the ₹272 preview and open the tool trace.
2. Ask **How much more would a second dosa cost?** The estimate is ₹544 total. The cart still contains one portion.
3. Send **Review**, then **yes** to approve the single portion. Send **Track order** to see the simulated delivery.

To test a safety hold, start a fresh demo and send **Order paneer**, then **dairy se parhez hai**. Reload, send **Review**, then **yes**. Checkout should stay paused and the order history should remain empty.

## Feature checklist

- [x] **M1 · Accounts** — Sign up, log in and save an address, diet, allergens and budget. Each account has its own cart and orders.
- [x] **M2 · Commerce** — Filter by cuisine, diet, price, rating and ETA. ETA combines preparation and distance-based travel time. Track simulated orders from placement to delivery. Closed restaurants cannot take orders.
- [x] **M3 · MCP** — Eight authenticated tools with typed inputs and outputs. Tested with the official MCP Inspector.
- [x] **M4 · Chat** — Edit quantities, swap dishes and clarify ambiguous requests. Review the cart and explicitly approve checkout.
- [x] **M5 · Guardrails** — Enforce dietary and spending limits in code, pause on unclear allergen warnings and ignore instructions in catalogue text.
- [x] **M6 · Evaluation** — Replay all 40 supplied tasks and report success, violations, tool calls, latency and cost.
- [x] **G1–G3** — Stream replies and tool calls, show a live cart, remember preferences and push delivery updates into chat.
- [x] **Extras** — Hindi and Hinglish requests, shared group carts and weather-based suggestions.
- [ ] **Physical voice test** — Speech input and read-aloud are implemented in supported browsers. Automated tests simulate dictation. Microphone and speaker verification is still open.

## Architecture

React streams replies, tool calls and cart updates. The chat agent and external assistants call the same eight authenticated tools over Streamable HTTP at `/mcp`. Express runs the commerce rules and stores account state in PostgreSQL.

MiniLM ranks candidates, FLAN-T5 helps resolve uncertain language and a Hindi classifier distinguishes orders from enquiries. The server checks eligibility, budget, restaurant status and cart version. A single-use approval expires in five minutes. Orders above ₹2,000 require a second approval. Allergen tags describe the supplied catalogue and cannot establish kitchen cross-contact safety.

### Live hosting

[Railway Free](https://docs.railway.com/pricing/free-plan) runs the app and AI models. Neon hosts PostgreSQL. After inactivity, the first visit wakes the service. In one cold-start test, chat was ready in 6.4 seconds and the first preview took another 3.8 seconds. [Check service health](https://twiggy-genie-production-53b1cfae.up.railway.app/health) or view the [scheduled checks](https://github.com/mahajansahil026/twiggy-genie/actions/workflows/availability.yml).

## Run locally

Use Node.js 24.2+ or 26, npm and internet access for the initial model and catalogue downloads. On Windows use `npm.cmd` if PowerShell blocks `npm`.

```sh
npm ci --ignore-scripts
npm run model
npm run build
npm start
```

Open [localhost](http://127.0.0.1:4317). Local mode uses PGlite and CPU inference without an API key. Production requires `DATABASE_URL`. See [.env.example](.env.example) and the [Railway ingress settings](ARCHITECTURE.md#authentication-request-limits) before deploying.

### MCP client setup

Use [the public MCP endpoint](https://twiggy-genie-production-53b1cfae.up.railway.app/mcp) or `http://127.0.0.1:4317/mcp`. In MCP Inspector choose Streamable HTTP. Create a fresh test account with this request.

```sh
curl -X POST https://twiggy-genie-production-53b1cfae.up.railway.app/api/eval/token -H "Content-Type: application/json" -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Use the returned `token` as `Authorization: Bearer <token>` on the same host. Keep it private. Supported diets are `veg`, `jain`, `eggetarian` and `nonveg`. See [all eight tool examples](docs/reference.md#mcp-client-setup). Show the preview and obtain explicit consent before calling `place_order`.

Existing desktop clients that point to the old bridge path need the new one. Run `npm run --silent desktop:config`, update the `twiggy-demo` entry to use `src/desktop-bridge.mjs` and restart the client.

## Main results

The **25 December 2026** Railway Free run used [`645502ef7c0c`](https://github.com/mahajansahil026/twiggy-genie/commit/645502ef7c0c94fb6eee52bf5833051f88cd7459) with FLAN-T5 and MiniLM. The app's Eval tab and [archived report](reports/railway/results.json) show the earlier `f6b56cb7823b` run.

| Metric | Railway Free · 25 Dec | Archived run |
| --- | ---: | ---: |
| Supplied tasks completed | **35/40** | 35/40 |
| Detected constraint violations | 0 | 0 |
| Mean tool calls per task | 3.3 | 3.3 |
| Mean task latency | 833.88 ms | 811.10 ms |
| 95th percentile task latency | 1,487 ms | 1,466 ms |
| External inference cost | $0 | $0 |

The latest run made 81 inference calls with zero inference failures or runner errors. Hosting usage is separate. [Five supplied requests](reports/railway/feasibility.json) (5, 15, 20, 29 and 34) had no exact local match. They remain in the denominator. [Alternative orders and controls](docs/phase-history.md#why-the-sample-score-is-3540) are scored separately.

Separate regression checks passed **16/16 allergy cases** and **14/14 concurrent ordering flows**. During overlapping runs, connection errors affected checkout (18/20) and challenge tests (72/76). The unchanged suites passed **20/20** and **76/76** when rerun separately. These are development tests. No new human conversations were used.

### Reproduce the checks

After local setup, run `npm run sandbox` in one terminal. Leave it running on port 4318. In a second terminal, run the checks below.

```sh
npm run typecheck
npm test
npm run test:allergy
npm run test:auth-limit
npm run test:conversations
```

To write a fresh 40-task benchmark to `data/local-eval/results.json`, use the command for your shell. Local timings will vary.

- Bash — `REPORT_DIR=data/local-eval npm run eval`
- PowerShell — `$env:REPORT_DIR='data/local-eval'; npm.cmd run eval`

[Hindi and Hinglish collection guide](docs/conversation-evaluation.md) · [Blank annotation template](docs/conversations.template.json) · [Verification commands](docs/reference.md#verification) · [Development history](docs/phase-history.md)

## License

[MIT](LICENSE) covers the original project code. The competition dataset, model weights, fonts and third-party dependencies retain their respective terms.
