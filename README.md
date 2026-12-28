# Twiggy Genie

A multilingual food-ordering simulator in English, Hindi and Hinglish. Search 3,000 dishes from 120 restaurants across six Indian cities. Orders stay in the simulation. No restaurant receives them and no payment is taken.

[Try the demo](https://twiggy-genie-production-53b1cfae.up.railway.app/) · [Benchmark](#main-results) · [Architecture](ARCHITECTURE.md) · [MCP tools](docs/reference.md#mcp-client-setup) · [AI usage](AI_USAGE.md)

## Try one order

Choose **Try the demo** for a Bengaluru profile with a ₹500 budget. No password is required.

1. Send **Order dosa**. The cart shows one portion for ₹272.
2. Ask **How much more would a second dosa cost?** Two would cost ₹544, ₹44 over budget. The cart should still contain one.
3. Send **Review**, then **yes** to confirm the single portion. Send **Track order** for delivery updates.

![A two-dosa estimate of ₹544 alongside the unchanged ₹272 cart](docs/price-check.png)

## Main results

**35 of 40 supplied tasks completed. Zero detected constraint violations.** The [recorded Railway run](reports/railway/results.json) and a local replay both missed tasks 5, 15, 20, 29 and 34. [Catalogue checks](reports/railway/feasibility.json) found no exact local listings for those requests. Different cities or quantities can produce valid alternatives, but those are different tasks.

| Recorded Railway benchmark | Result |
| --- | ---: |
| Mean tool calls per task | 3.3 |
| Inference calls | 81 |
| Inference failures | 0 |
| Mean task latency | 811 ms |
| 95th percentile latency | 1,466 ms |

These figures describe the archived run at `f6b56cb7823b`. The benchmark covers supplied tasks. It cannot establish performance on unseen conversations or guarantee ingredient safety. See the [later run, concurrent test failures and reruns](docs/verification.md#main-results) and [conversation evaluation method](docs/conversation-evaluation.md).

## Why a price question leaves the cart alone

MiniLM ranks candidates, FLAN-T5 helps interpret uncertain language and a Hindi classifier distinguishes orders from enquiries. The chat agent and external assistants use the same eight authenticated MCP tools. Server code checks dietary restrictions, spending limits, restaurant status and cart version.

```mermaid
flowchart TD
  A[Chat request] --> B{What did the user ask?}
  B -->|Price question| C[Read the cart]
  C --> D[Calculate an estimate in memory]
  B -->|Order change| E[Validate and edit the cart]
  E --> F[Preview the current version]
  F --> G[Wait for explicit approval]
  G --> H[Recheck constraints and save the simulated order]
```

A quote clears pending chat consent. The next order needs a fresh review. An uncertain allergen disclosure can pause checkout across reloads. The catalogue cannot verify kitchen cross-contact.

[Read-only simulation](src/agent/simulation.ts) · [Checkout logic](src/agent/checkout.ts) · [Regression tests](tests/phase11-test.ts) · [Code layout](docs/layout.md)

## Run locally

Use Node.js 24.2+ or 26, npm and internet access for the first model and catalogue downloads. Local mode runs CPU inference and PGlite without an API key. Production uses PostgreSQL.

```sh
npm ci --ignore-scripts
npm run model
npm run build
npm start
```

Open [localhost:4317](http://127.0.0.1:4317). On Windows, use `npm.cmd` if PowerShell blocks `npm`.

### Reproduce the checks

Start `npm run sandbox` on port 4318. In a second terminal, run the following.

```sh
npm run typecheck
npm test
npm run test:phase11
npm run test:allergy
npm run test:conversations
```

To preserve the published reports, use `REPORT_DIR=data/local-eval npm run eval` in Bash or `$env:REPORT_DIR='data/local-eval'; npm.cmd run eval` in PowerShell.

### MCP client setup

Connect over Streamable HTTP at `/mcp`. Follow the [authentication guide](docs/verification.md#mcp-client-setup) and [tool examples](docs/reference.md#mcp-client-setup). Keep bearer tokens private.

## Feature checklist

The [full checklist](docs/verification.md#feature-checklist) covers account isolation, simulated commerce, voice support and remaining manual checks. [Availability checks](https://github.com/mahajansahil026/twiggy-genie/actions/workflows/availability.yml) track the hosted app.

## License

[MIT](LICENSE) covers the original code. The dataset, models, fonts and dependencies retain their respective terms.
