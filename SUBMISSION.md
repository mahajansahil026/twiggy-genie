# Twiggy Genie • Judge demo and submission

[Phase 3 demo and release checks](PHASE3-WALKTHROUGH.md) · [Public repository](https://github.com/mahajansahil026/twiggy-genie)

**Live application** [https://twiggy-genie-production-53b1cfae.up.railway.app](https://twiggy-genie-production-53b1cfae.up.railway.app)

Use the application root for the form. The MCP endpoint is /mcp. Confirm account coverage through 31 January before locking the links.

## A 90-second demo

1. Start in a clean Bengaluru account. Ask “₹300 ke andar spicy veg chahiye, peanut nahi, 30 minute mein.” Show the saved constraints and the actual search call. With the city-centre approximation in demo-check.mjs, four matches qualify. D2114 wins on ETA and rating and ties for lowest price. Show it only once.
2. Add one D2114. Preview ₹272. Say “make it two”. Two cost ₹544. Keep the original cart intact and ask whether to keep one or change the budget. Never treat an edit as consent. Show how a stale preview fails after a successful cart change.
3. Ask for one, display a fresh preview, wait for explicit approval and track delivery. Demonstrate a rejected replay from Inspector with the same account. Use a personal token for cross-client continuity, since the evaluation endpoint always creates a new account.
4. Show the evaluation report and one real failed run with its fix. Explain the difference between a search test, a complete agent evaluation and a database transaction test.

Run node demo-check.mjs next to the supplied ZIP with Node and tar. The script checks the sample query only. It uses mean Bengaluru restaurant coordinates, 20 km/h, spice 4–5, integer rupees, no extra charges, catalogue allergen tags and is_open. It compares rankings after removing or replacing all descriptions. It does not test a model or MCP.

## Evidence worth building

- [Swiggy](https://www.swiggy.com/corporate/press-release/swiggy-now-lets-you-order-food-dineout-and-shop-on-instamart-directly-inside-chatgpt-and-claude/) demonstrates multi-assistant ordering. Show a cross-client cart edit and recovery from an outdated quote.
- [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) supports inline UI in compatible hosts. Make view_cart return usable structured data and text first. An optional embedded review card must use the same eight tools.
- [DoorDash](https://about.doordash.com/es-us/news/feast-with-friends-group-orders-now-on-mobile) demonstrates shared carts. Add a group feasibility check before inviting friends. Require an eligible dish for each person from one restaurant within the combined budget. Keep dietary details private. Restrict checkout to the owner.
- [OpenAI](https://developers.openai.com/api/docs/guides/agents/guardrails-approvals) recommends treating tool results as untrusted. Exercise R007, R023, R041, R058, R077, R096, R111 and R118 with original and stripped descriptions. Compare allowed actions and final database state.
- [Anthropic](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) explains agent evaluation design. Check actual state, allow multiple valid choices and report repeated-trial consistency separately from single-run success.

## Form readiness

The form locks links on submission. It shows 27 Dec 11:59 PM IST. Target 26 Dec 8 PM because a separate rule gives an earlier deadline.

- [ ] Fresh public GitHub URL created after 21 Dec midnight. Review genuine commits across the five days. Never backdate.
- [x] Scan tracked files and entire Git history for secrets. Ignore .env, ZIP, private data and traces.
- [ ] Public live app URL tested in incognito with a new account. Keep online through 31 Jan. Document /mcp and POST /api/eval/token at the same origin.
- [x] README.md covers setup, .env.example, test login instructions, feature status, AI usage log, eval metrics and MCP setup.
- [x] ARCHITECTURE.md covers diagram, data model, assumptions and trade-offs. Verify exact tool names against ROADMAP.md.
- [x] Update the draft below to reflect only shipped features. The interview starts from these three lines. Check the 600-character limit.
- [ ] Entrant personally reviews the declaration of authorship and understanding before locking links. Save the submission receipt.

## Draft for the form • use after verifying the implementation

Twiggy Genie helps people find meals within their diet, budget and delivery time, then confirm and track simulated orders from chat or an MCP client.
React and Express share eight authenticated MCP tools backed by PostgreSQL, with server-side checks and single-use order previews.
Next I would compare the on-server FLAN-T5 and MiniLM pipeline against a cloud interpreter using the same 40 tasks and report cost and latency.
