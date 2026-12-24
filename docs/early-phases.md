# Twiggy Genie • Phased release plan

## Phase 1 • Explicit replacements • Implemented locally

[Instacart replacement preferences](https://docs.instacart.com/storefront/products/replacement_instructions) and [MCP tool guidance](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) informed the decision to separate suggestions, edits and checkout.

Walkthrough exercise — select Spicy under ₹300, add the first dosa, wait for the preview to finish and ask “less spicy” or “kam teekha”. Compare spice, allergens, estimated cart ETA and total. Choose Swap or type “swap 1”. Only the next explicit approval places the order. Ask for a new list if you change the cart elsewhere.

Open src/commerce/commerce.ts at get_menu. The optional replace_dish_id simulates each replacement on a cloned cart using the real edit rules. The original stays intact. src/agent/agent.ts stores the proposed IDs and current version. add_to_cart checks expected_version under the account lock. Show tests/test.ts for the concurrent-edit regression and tests/browser.mjs for the desktop UI journey. The official set does not directly grade these swap choices.

## Phase 2 • Explain failed searches and measure recovery • Implemented locally

[Demo, meal planner and tests](PHASE2-WALKTHROUGH.md) · [Single run](../reports/results.json) · [Repeated run](../reports/repeated.json) · [Additional scenarios](../reports/challenges.json)

Show the exact reason for no match using server-side counts. Never drop diet, allergen, city or closed-restaurant checks. Offer one user-controlled change, such as trying another dish at the same budget. Preserve the exact-request result and separately score whether an explicitly selected alternative meets all retained requirements. Exercise cases 5, 15, 20, 29 and 34. Reject automatic substitutions and test a follow-up refusal.

Use [τ-bench](https://arxiv.org/abs/2406.12045) as inspiration for repeated runs. Compare expected and observed database state across three fresh sessions per scenario. Report all-three success, failure reasons, extra calls and latency. Keep this separate from the original 40-case report.

## Phase 3 • Railway and Neon verified

[Walkthrough and release checks](PHASE3-WALKTHROUGH.md). The [live Railway app](https://twiggy-genie-production-53b1cfae.up.railway.app) runs independently of the laptop with server-side inference and claimed Neon PostgreSQL. The optional cloud OpenAI comparison remains open.

Publish the reviewed source and deploy one persistent service. Run the SDK suite and Inspector over HTTPS with separate user tokens. Validate shared cart edits, cancellation, restart persistence and event reconnect. Compare local MiniLM and optional cloud interpretation using the same scorer. Verify no keys are present in history. Do not lock submission URLs until tested independently.

## Phase 4 • Group readiness and language polish

[Phase 4 walkthrough](PHASE4-WALKTHROUGH.md) covers shared subtotals, host review locks, semantic follow-ups, the redesigned web app, editable voice transcripts and multilingual examples. The new tests check stale approvals, concurrent guest additions and ambiguous requests.

## Phase 5 • Robustness and release checks

[Phase 5](PHASE5-WALKTHROUGH.md) added thirty ordering regressions, phrase streaming and database-backed status snapshots.

## Phase 6 • Final verification and walkthrough

[Phase 6](PHASE6-WALKTHROUGH.md) adds exact personal dish lookup, visible order limits, multilingual follow-ups, a daily public check and a step-by-step rehearsal. See [submission](../SUBMISSION.md) for the three lines and two URLs.
