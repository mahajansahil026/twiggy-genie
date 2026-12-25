# Twiggy Genie • Final submission

**Target submission by 26 December 2026 at 8 PM IST.** The [published rules](https://acciojob.com/aiopen/rules) give 26 December at 11:59 PM. The signed-in form showed 27 December at 11:59 PM IST. Use the earlier deadline and allow time for the walkthrough. Links lock on submission.

## Copy these two links into the portal

**Public GitHub repository**

https://github.com/mahajansahil026/twiggy-genie

**Live working solution**

https://twiggy-genie-production-53b1cfae.up.railway.app

Submit the application root above. Use `/mcp` only for MCP clients. The [client setup](README.md#mcp-client-setup) explains how to obtain a fresh bearer token. Keep tokens out of the form.

## Three lines for the form

```text
Twiggy Genie finds meals, edits carts and tracks simulated orders in chat or through eight authenticated MCP tools.
MiniLM, FLAN-T5 and a Hindi classifier assist interpretation. PostgreSQL stores cart limits and expiring approvals.
Next I’d measure how often Genie asks the right question on new Hindi and Hinglish conversations.
```

The three lines use 329 of 600 characters, including two line breaks. Check the wording against what you can demonstrate and explain.

## Feature checklist

Checked on **25 December 2026** against Railway Free build `645502ef7c0c`. See the [full checklist](README.md#feature-checklist) and [evaluation comparison](README.md#main-results).

- [x] **M1–M2** — Sign-up, login, isolated carts and orders, catalogue filters, travel-based ETA, closed restaurants and simulated delivery.
- [x] **M3** — `POST /api/eval/token` created fresh accounts for all four diets. MCP Inspector completed an order and cancellation over `/mcp`.
- [x] **M4–M5** — Multi-turn edits, clarification, preview and explicit approval, a second approval above ₹2,000, dietary and budget checks, and untrusted menu text handling.
- [x] **M6** — 35/40 supplied tasks completed, zero recorded constraint violations, 3.3 tool calls per task, 833.88 ms mean latency, 1,487 ms p95 and $0 external inference cost. Five requests had no exact local match.
- [x] **Additional checks** — 16/16 allergy cases and 14/14 concurrent flows passed. After connection errors in overlapping runs, checkout and challenge tests passed 20/20 and 76/76 in separate reruns.
- [x] **Extras** — Streaming tool trace, preference memory, live order updates, Hindi and Hinglish, group carts and weather suggestions.
- [ ] **Optional hardware check** — Verify microphone input and spoken replies on a supported device before demonstrating voice. Automated tests used simulated dictation.

The eight required tool names are `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order` and `cancel_order`.

## Before locking the links

- [ ] Verify the public repository and its genuine history after the final push. The repository was created on 22 December. The portal mentions commits across five days. Check the actual dates before attesting.
- [ ] Review [setup and demo access](README.md), [.env.example](.env.example), [AI usage](AI_USAGE.md) and [architecture](ARCHITECTURE.md). Repeat the secret scan and check [CI](https://github.com/mahajansahil026/twiggy-genie/actions) after the last change.
- [ ] Run `npm run check:live`. In a private window choose **Try the demo**, send **Order dosa under ₹500**, inspect the preview, approve and cancel promptly. The Eval tab shows an archived run. Use [health](https://twiggy-genie-production-53b1cfae.up.railway.app/health) to identify the running build.
- [ ] Rehearse with a timer, camera and microphone. The one-attempt walkthrough is worth half of Round 2. Explain why approvals live in code, when Genie asks a question, one failed evaluation and how you checked AI-assisted work.
- [ ] Check both pasted links, confirm the declaration personally if accurate, submit and save the receipt.

## Hosting through 31 January 2027

Railway Free was active on 25 December with no scheduled cancellation. The next monthly cycle starts **25 January 2027 IST**. Neon hosts PostgreSQL. The app wakes on demand. One measured start took 6.4 seconds to reach chat, then another 3.8 seconds to preview the first order.

- [ ] Check [Railway usage](https://railway.com/workspace/usage) and [Neon](https://console.neon.tech/) on 4 and 18 January. Keep idle sleep enabled. Exhausting the [Free allowance](https://docs.railway.com/pricing/free-plan) can stop the service.
- [ ] On 25 January, verify the [Free plan](https://railway.com/workspace/plans) renewed and retest the original URL. Keep the service and domain through 31 January. Review [availability history](https://github.com/mahajansahil026/twiggy-genie/actions/workflows/availability.yml) if anything fails. Four scheduled checks per day cannot guarantee uptime.

## Walkthrough resources

[Final rehearsal](docs/PHASE11.md) · [Engineering decisions](docs/AI-ENGINEERING.md) · [Timed rehearsal](docs/PHASE6-WALKTHROUGH.md) · [Phase 7](docs/PHASE7-WALKTHROUGH.md) · [Phase 8](docs/PHASE8-WALKTHROUGH.md) · [Phase 9](docs/PHASE9-WALKTHROUGH.md) · [Phase 10](docs/PHASE10-WALKTHROUGH.md)

The app uses simulated orders, illustrative photographs and catalogue dietary labels. Do not use it for medical decisions or real purchases.
