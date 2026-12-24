# Twiggy Genie

Order a simulated meal in chat or through an MCP assistant. Search 3,000 dishes at 120 restaurants across six Indian cities, change a cart and follow delivery updates. No payment is taken and no restaurant receives an order.

[Try the app](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Architecture](ARCHITECTURE.md) · [AI usage](AI_USAGE.md) · [Development history](docs/phase-history.md) · [Code layout](docs/layout.md)

## Try one order

Choose **Try the demo** for a fresh vegetarian account in Bengaluru with a ₹500 budget. No password is required. Use test data only.

1. Send **Order dosa**. Check the ₹272 preview and open the tool trace.
2. Ask **How much more would a second dosa cost?** The estimate is ₹544 total. The cart still contains one portion.
3. Send **Review**, then **yes** to approve the single portion. Send **Track order** to see the simulated delivery.

## Architecture

React streams replies, tool calls and cart updates. The chat agent and external assistants call the same eight authenticated tools over Streamable HTTP at `/mcp`. Express runs the commerce rules and stores account state in PostgreSQL.

MiniLM ranks candidates, FLAN-T5 helps resolve uncertain language and a Hindi classifier distinguishes orders from enquiries. The server checks eligibility, budget, restaurant status and cart version. A single-use approval expires in five minutes. Orders above ₹2,000 require a second approval. Allergen tags describe the supplied catalogue and cannot establish kitchen cross-contact safety.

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

The [recorded Railway run](reports/railway/results.json) used revision `f6b56cb7823b`. It completed **35/40 supplied tasks** with zero detected constraint violations, 3.3 tool calls per task, 811 ms mean latency, 1,466 ms p95 and $0 external inference cost. Hosting is separate. The [additional scripted checks](reports/railway/challenges.json) passed 76/76. These results describe those test sets.

### Why the sample score is 35/40

[Five requests](reports/railway/feasibility.json) had no exact local match. An accepted alternative is scored separately. See the [control profiles](docs/phase-history.md#why-the-sample-score-is-3540).

To reproduce the checks, run `npm run sandbox` in a separate terminal. In a second terminal run `npm run typecheck`, `npm test`, `npm run test:allergy`, `npm run test:auth-limit` and `npm run test:conversations`. Set `REPORT_DIR` to `data/local-eval` before `npm run eval` to preserve the archived results.

[Hindi and Hinglish collection guide](docs/conversation-evaluation.md) · [Blank annotation template](docs/conversations.template.json) · [Verification commands](docs/reference.md#verification)

## License

[MIT](LICENSE) covers the original project code. The competition dataset, model weights, fonts and third-party dependencies retain their respective terms.
