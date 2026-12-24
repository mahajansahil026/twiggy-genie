# Twiggy Genie · Final verification and interview

[Live app](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Public repository](https://github.com/mahajansahil026/twiggy-genie) · [Submission text](../SUBMISSION.md) · [Build checks](https://github.com/mahajansahil026/twiggy-genie/actions/workflows/check.yml)

## 1. Start with a fresh session

Open **Try the demo** in a private window. The demo supplies Bengaluru, vegetarian and ₹500. It creates a unique test account so the judges need no shared password. Never paste an authorization token or database URL into the interview, form or repository. Orders and delivery are simulated.

Check the [service health](https://twiggy-genie-production-53b1cfae.up.railway.app/health) and [recorded results](https://twiggy-genie-production-53b1cfae.up.railway.app/api/report). The running revision identifies the server. The report revision identifies the application that generated those measurements. New tests do not overwrite the historical results.

## 2. Rehearse for 15 minutes

Use the first 15 minutes as a timed practice session. Leave up to five minutes for follow-up questions. Keep your camera and microphone ready for the one-attempt interview. Explain the decisions in your own words and point to code you personally reviewed.

| Minutes | Demonstration | Engineering explanation |
|---|---|---|
| 0–2 | Show the live app and Connect panel without revealing a token. | [Server](../src/server.ts) exposes an authenticated Streamable HTTP MCP endpoint. Genie and external clients call the same eight tools. [Commerce](../src/commerce/commerce.ts) validates the account, menu, ETA, price, diet and exclusions. |
| 2–4 | Send **Order dosa**. Open the tool trace and the order checks. | MiniLM ranks eligible candidates, FLAN-T5 helps interpret requests and a Hindi classifier assists language handling. On this deployment inference runs on the server CPU. Prices come from the catalogue. |
| 4–6 | Ask **Is that under 250?** and **How much for two of the same?** | [Simulation](../src/agent/simulation.ts) reads the basket once. A ₹272 item is ₹23 above the strict ₹249 maximum. Two cost ₹544, ₹44 over the original ₹500 budget. The real cart still contains one. A question clears the chat's pending approval. |
| 6–8 | Say **Review**, then **Yes, but only if it is under 250**. Refresh and try **Review**, **yes**. | A condition tightens the saved cap, increments the cart version and invalidates the preview. A fresh review stays blocked. An exact yes alone cannot create an order. |
| 8–10 | Clear the cart. Send **Order paneer**, then **Please, I need dairy-free food**. Show the hold. | A prefix previously caused the personal requirement to be missed. [The shared check](../src/agent/followup.ts) now recognizes it during routing and extraction. A menu search alone does not change the user's diet. The catalogue cannot establish cross-contact safety. |
| 10–12 | Clear the cart. Save a ₹1,000 budget. Send **Order dosa**, **Add two more, so three in total**, **Actually, make that three. Wait, just two.** Review and say **yes**. | [Portion handling](../src/agent/portion-plan.ts) checks the relative and final counts. [Checkout](../src/agent/checkout.ts) requires fresh consent. Show the receipt and status transitions. Orders over ₹2,000 need a second approval. |
| 12–15 | Open **Eval → Experiments**, then **Activity** and **Results**. | Distinguish regression results from the 40 supplied tasks. Describe one failed evaluation, the specific cause, the fix and how you verified it. Explain what AI wrote and what you personally tested. |

The normal simulated lifecycle takes about a minute. Demonstrate cancellation on a **separate** order while still placed or accepted. For group planning, use the [four-diner example](PHASE9-WALKTHROUGH.md). A vegetarian host cannot admit a chicken dish.

### Four fixes you can demonstrate in two minutes

Start with an empty cart, a vegetarian profile in Bengaluru and a ₹1,000 budget. Send **Order dosa**. Explain each difference using the cart and the tool trace.

| Say this | What went wrong before | What to show now |
|---|---|---|
| Is that under 250 rupees, including delivery? | The fee qualifier caused a question to tighten the saved budget. | [Quote handling](../src/agent/simulation.ts) uses only `view_cart`. The simulation adds no fee. ₹272 is ₹23 above the strict maximum of ₹249. The saved limit remains ₹1,000. |
| How much more would a second dosa cost? | The chat started a new search. | ₹272 extra, ₹544 total, one real portion. If two already exist, Genie asks what quantity to price. An unknown name cannot silently select a different item. |
| Make it two → Just kidding, go back to one | The correction left two portions in the basket. | [Portion handling](../src/agent/portion-plan.ts) sets one portion and requires a fresh review. An old approval fails. A tentative question leaves the quantity unchanged. |
| 250 is my hard stop → Review → yes | The numeric cap was missed and a later approval could order over budget. | [Budget parsing](../src/agent/recovery.ts) treats ₹250 as inclusive. The ₹22 excess pauses checkout. The [test](../tests/phase11-test.ts) also tries the obsolete confirmation directly. |

The interview may ask why a question clears chat consent but leaves cart data intact. Chat consent determines whether the next message can authorize an order. Cart limits determine which orders the database allows. An explicit restriction or quantity edit changes the cart version and invalidates the old receipt.

## 3. Practice the hard questions

**Why is the confirmation ID in code?** A model can misunderstand a conditional yes. A server-side preview binds the receipt to the authenticated account and current basket. Under a database lock, placement checks the stored hash, current receipt and five-minute expiry. The ID is consumed on placement. Outside Genie a third-party assistant must still ask the human.

**When do you ask rather than act?** If two totals conflict, multiple lines could match or a limit cannot be determined, ask a focused question. A recognized unresolved checkout condition can also pause the cart. A request for a quote does not authorize a purchase. A direct refusal dismisses outstanding approval IDs.

**What actually failed?** In Phase 10 the first reserved run passed 39/40 because a personal dairy restriction was interpreted as browsing. Phase 11 found another wording with a polite prefix. The regression checks a persisted hold and tries the old confirmation directly. Show [the test](../tests/phase11-test.ts). The original numbers remain in [the report](../reports/phase10/summary.json).

**Why 35/40?** Five supplied requests had no exact eligible local match. [The independent check](../reports/railway/feasibility.json) compares CSV and JSON and exercises alternatives separately. For example, ten paneer biryanis in Pune with a ₹400 limit cannot be silently reduced to four. The original completion score stays 35/40.

**What would you do next?** Collect consented conversations from new speakers, score clarification quality separately from completion and test real speech in noisy environments. The 200 synthetic prompts were AI-authored. After debugging, all became regression cases.

## 4. Verify a release

Use [the setup instructions](../README.md#run-locally) first. The following PowerShell checks talk to the deployed service. They create disposable accounts and simulated orders. They never charge a card. Run the Inspector install step once if needed.

```powershell
$env:BASE = "https://twiggy-genie-production-53b1cfae.up.railway.app"
$env:REPORT_DIR = "data/final-recheck"
npm.cmd run check:live
npm.cmd run test:phase11
npm.cmd run test:inspector:journey
npm.cmd run test:desktop
npm.cmd run browser:phase10
npm.cmd run browser
npm.cmd run eval
```

Check the [automated workflow](../.github/workflows/check.yml) for the broader local regression run, the production container, isolated PostgreSQL and restart persistence. The browser suite simulates speech events. Verify your actual camera, microphone and browser permissions separately.

## Hosting and recovery

1. Bookmark the [public availability runs](https://github.com/mahajansahil026/twiggy-genie/actions/workflows/availability.yml). GitHub schedules four read-only checks per day through January 31, 2027. Start times can vary. The checks verify frontend assets, PostgreSQL health, model configuration, report revision and rejection of unauthenticated requests. They do not create accounts, measure human speech or prove continuous uptime.
2. Check [Railway Plans](https://railway.com/workspace/plans) and usage before the trial or credits expire. The [trial section](https://docs.railway.com/pricing/free-plan#trial) warns that a plan switch and redeployment may be required. Keep the original service and domain. If you choose a paid plan, inspect the cost before accepting. A Free service may sleep and can stop if its monthly allowance is exhausted.
3. If an availability run fails, first open the health URL. Check the active deployment, usage limits and logs. Confirm the linked Neon project is active and within its [plan allowances](https://neon.com/docs/introduction/plans). Keep connection details private. If a plan change has stopped the service, redeploy the verified release on the original Railway service. Do not recreate the database.
4. Recheck the same public URL from a private browser and run the verification commands. Check the first live visit after inactivity, especially after any plan transition.

## 5. Submit personally

The supplied portal images disagree on the deadline. Use December 26, 2026 at 8 PM IST as a conservative target until the organizer confirms the cutoff. Review the actual public commit dates. The portal mentions five days of commits. Preserve genuine timestamps and keep any remaining verification work authentic.

1. Open the public repository and app in a signed-out window. Confirm the repo has [README](../README.md), [architecture](../ARCHITECTURE.md), [.env.example](../.env.example), [AI usage](../AI_USAGE.md) and test access instructions.
2. Use the exact repository and root application links in [SUBMISSION.md](../SUBMISSION.md). Do not submit the MCP endpoint as the app URL.
3. Paste the three-line summary after confirming it matches your implementation and plans.
4. Only you can attest to your work and understanding. Read the declaration carefully before checking it. Links lock on submission.
5. Save the receipt and prepare for the single interview attempt. Keep the live app available through January 31.
