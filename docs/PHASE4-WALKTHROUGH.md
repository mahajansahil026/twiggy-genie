# Twiggy Genie • Phase 4 walkthrough

[Live app](https://twiggy-genie-production-53b1cfae.up.railway.app) · [Architecture](../ARCHITECTURE.md) · [Automated checks](https://github.com/mahajansahil026/twiggy-genie/actions) · [Release checklist](PHASE3-WALKTHROUGH.md)

Use a fresh demo and a second private browser window. Both accounts start in Bengaluru with a vegetarian profile and ₹500. All purchases are simulations. Use sample details. Keep private tokens and invite links off screen when recording. Run these examples yourself and explain the decisions in your own words.

## A 17-minute rehearsal

### 0–2 minutes • Explain the problem

Show the welcome screen. Choose **Try the demo**. The app turns a conversation into a sequence of authenticated tool calls. Both Genie and an external assistant reach the same eight MCP tools. React streams the answer, tool timings and current cart. Express serves the web app, MCP and commerce endpoints. The database is Neon PostgreSQL. Railway hosts the app and both models.

### 2–5 minutes • Search and refine

1. Type **Find dosa under ₹500 without peanuts**. Expand AI details. [src/agent/focus.ts](../src/agent/focus.ts) runs quantized FLAN-T5 Small to extract a short phrase. The phrase must be present in the original text. It falls back to the request on negations. [src/commerce/commerce.ts](../src/commerce/commerce.ts) applies diet, allergen tags, city, opening status, budget, quantity, spice and delivery time. ETA combines preparation and travel.
2. Ask **Which would be easiest on my wallet?** Open AI details again. [src/agent/rank.ts](../src/agent/rank.ts) embeds this follow-up and compares it with nine example phrases representing price, time and rating. It uses normalized vectors, so the dot product is cosine similarity. It takes the strongest example for each category. The winner needs at least 0.47 similarity and a margin of 0.06 over second place. These are design choices checked on examples, not calibrated probabilities.
3. Ask **Which one is the best overall?** Ambiguous matches trigger one question. Select **Fastest**. The server sorts the entire eligible pool before slicing six results. Try **under ₹280**, then **Compare 1 and 2**. Genie computes the actual price and time differences. Selecting **option 2** asks for review. No model can authorize payment.
4. Say **no** and then **clear cart**. Declining a preview stops checkout and preserves the cart until explicitly cleared.

### 5–8 minutes • Speak and clarify

Select हिंदी. Press the microphone and say **डोसा या पिज्जा पाँच सौ रुपये तक**. Edit the transcript to **डोसा या पिज्जा ₹५०० तक बिना मूंगफली** before sending. The parser supports numerical amounts, including Devanagari digits. It does not interpret all spoken number phrases. Typed input works if browser speech recognition is unavailable. The microphone uses the browser speech service and may require permission and a network connection.

Choose **डोसा**, then **सबसे सस्ता**, then **पहला**. The preview includes price and ETA. Try **हाँ लेकिन बाद में**. The extra words prevent approval. Use **ऑर्डर दिखाओ** for a new preview. **हाँ** confirms only that review. Enable Read replies for browser speech synthesis. Supported phrases are in [src/agent/dialogue.ts](../src/agent/dialogue.ts). Language support covers common ordering phrases. Some responses and navigation remain in English.

### 8–11 minutes • Show a real guardrail

In a fresh account, try **order dosa, avoid sesame**. The catalogue has no sesame field. The assistant stops instead of assuming an unverified dish is eligible. Show the code path from [src/agent/agent.ts](../src/agent/agent.ts) to the separate [commerce checks](../src/commerce/commerce.ts). A fresh profile, a different tab or an external client can change the cart. The server validates account ownership, quote expiry, receipt digest and the one-use confirmation inside the transaction. A total over ₹2,000 requires an additional approval. The web client also sends a marker for the exact review visible in that tab.

A real regression worth explaining involved **quantity zero**. A truthiness check treated zero as missing, so the last item stayed in the cart. The corrected parser sends a remove operation. [tests/refinement.ts](../tests/refinement.ts) checks the saved cart and a later attempted confirmation. Another involved the restart test. Orders must survive a restart while a chat approval must expire. The test now asserts those outcomes separately.

### 11–14 minutes • Demonstrate shared ordering

1. On desktop open **Group** in the cart and create an invite. Open it in a separate private session. Enter a short alias and choose **Spicy under ₹300**. Use the plus button on the first choice. Only one portion is added to the host cart.
2. The host sees a per-person subtotal. The public receipt excludes the guest’s account identifier, address and dietary profile. Each addition checks the guest’s cumulative budget and the host’s bill. The group supports seven guests.
3. Select **Review order** as host. A second guest addition must fail while locked. Reopen guest edits. The old approval disappears. A new review is required. Checkout or clearing the cart revokes active links. Links expire after an hour.
4. [src/server.ts](../src/server.ts) checks the link again after acquiring the host row lock. [src/storage/db.ts](../src/storage/db.ts) commits state only when the transaction succeeds. This prevents simultaneous guest updates from silently overwriting each other. The subtotals explain costs. They do not split real payments.

### 14–17 minutes • Defend the evidence

Open **Eval**. Its source is a recorded Railway benchmark with the revision in the README. Compare the latest rerun with the recorded result. The official sample has 40 cases covering 13 distinct requests. It is possible for the agent to act safely and still fail to satisfy a task. Five cases lack an exact match in the given city. Case 5 also cannot reach the requested high-value approval within its ₹400 cap. An alternative counts only in the separate recovery measurement.

Open [tests/phase4.ts](../tests/phase4.ts) to show the new assertions on persisted state. [tests/browser.mjs](../tests/browser.mjs) checks desktop and mobile, two accounts, stale previews, an interrupted response and editable English and Hindi transcripts. It simulates speech events. [tests/widget-test.mjs](../tests/widget-test.mjs) loads the remote cart in a test host using the official MCP Apps bridge. [tests/lifecycle.mjs](../tests/lifecycle.mjs) verifies delivery and guest isolation. These checks cannot predict hidden scores.

## Reproduce the tests

Start with the setup in [README](../README.md). In a separate terminal use npm run sandbox for isolated testing. For a hosted check, set BASE to the public app. Running these commands creates simulated users and purchases. Use a private report directory to keep the committed benchmark intact.

~~~powershell
$env:BASE = "http://127.0.0.1:4318"
$env:REPORT_DIR = "data/phase4-rehearsal"
npm.cmd run typecheck
npm.cmd run policy
npm.cmd test
npm.cmd run browser
npm.cmd run eval
npm.cmd run reliability
npm.cmd run challenges
npm.cmd run test:lifecycle
~~~

For the PostgreSQL release check, Inspector and production restart instructions see [Phase 3](PHASE3-WALKTHROUGH.md). Run the isolated restart test only on a disposable database.

## Questions to practise

- **Why two AI models?** FLAN-T5 extracts a phrase. MiniLM ranks eligible dishes and recognizes a narrow set of follow-up preferences. Both run on CPU. They have no checkout permissions.
- **What if “best” means two things?** Ask the user to choose a priority. Compare actual numbers before staging a selection.
- **What happens if two tabs review different carts?** The browser marker identifies the visible review. Only the server-held confirmation secret and matching receipt can place the order.
- **What would you improve next?** Collect more native Hindi and Hinglish examples, test real speech across devices, calibrate thresholds using held-out requests, and move ephemeral conversation state to shared storage before scaling to multiple replicas.
- **Where did AI help development?** Read [AI_USAGE.md](../AI_USAGE.md), identify what was generated and describe the tests and code you personally inspected.
