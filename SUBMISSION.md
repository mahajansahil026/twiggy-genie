# Twiggy Genie • Final submission

[Phase 11 final rehearsal](docs/PHASE11.md) · [Phase 10 walkthrough](docs/PHASE10-WALKTHROUGH.md) · [Phase 9 walkthrough](docs/PHASE9-WALKTHROUGH.md) · [Phase 8 walkthrough](docs/PHASE8-WALKTHROUGH.md) · [Phase 7 walkthrough](docs/PHASE7-WALKTHROUGH.md) · [Eight engineering decisions](docs/AI-ENGINEERING.md) · [Timed rehearsal](docs/PHASE6-WALKTHROUGH.md) · [Live health](https://twiggy-genie-production-53b1cfae.up.railway.app/health) · [Latest CI](https://github.com/mahajansahil026/twiggy-genie/actions)

## Copy these two links into the portal

**Public GitHub repository**

https://github.com/mahajansahil026/twiggy-genie

**Live working solution**

https://twiggy-genie-production-53b1cfae.up.railway.app

Use the application root above. The remote MCP server is at the same host under `/mcp`. The [README](README.md) explains how to create a fresh user and connect.

## Three lines for the form

Twiggy Genie finds meals, edits carts and tracks simulated orders in chat or through eight authenticated MCP tools.
MiniLM, FLAN-T5 and a Hindi classifier assist interpretation. PostgreSQL stores cart limits and expiring approvals.
Next I’d measure how often Genie asks the right question on new Hindi and Hinglish conversations.

The text above is 329 characters including two line breaks. The form allows 600. Read it aloud and use your own wording if you prefer. Expect questions about each claim.

## Before locking the links

- [ ] Rehearse once with a timer, camera and microphone. The one-attempt interview is worth half of Round 2. Be ready to explain the code you shipped, where AI helped and how you checked it.
- [ ] Recheck the public repo, its creation date and genuine commit history across the build window. The portal mentions commits across five days. Preserve actual dates. Keep the source free of secrets and repeat the history scan after any changes.
- [ ] Open the live link in a new private window. Select **Try the demo**, ask **order dosa under ₹500**, inspect the preview, approve and cancel promptly. Check the Eval tab and the displayed build number. Never paste a private token into the form.
- [ ] Run `npm run check:live` and inspect the [public check history](https://github.com/mahajansahil026/twiggy-genie/actions/workflows/availability.yml). Four daily samples cannot guarantee uptime. Check the [Railway trial rules](https://docs.railway.com/pricing/free-plan) and the [plans page](https://railway.com/workspace/plans) before the grant expires. If service stops, select the continuing plan and redeploy at the same URL.
- [ ] Ensure Railway and Neon can serve requests through 31 January. Check credits, trial transition, service status and the database in the hosting dashboards. After a plan change, retest the same URL from a different device.
- [ ] Check [setup, test access and feature status](README.md), [.env.example](.env.example), [AI usage](AI_USAGE.md) and [architecture](ARCHITECTURE.md). Confirm the eight tool names with the official MCP Inspector.
- [ ] Resolve the date discrepancy in the signed-in portal. The form shows 27 December at 11:59 PM IST, while the rules image says 26 December at 11:59 PM. Aim for 26 December at 8 PM IST.
- [ ] Personally confirm the declaration only once it is accurate. The portal locks links on submission. Save the receipt.

The app uses simulated orders, illustrative photographs and catalogue dietary labels. Do not use it for medical decisions or real purchases.
