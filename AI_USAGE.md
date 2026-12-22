# AI usage log

Codex assisted with interpreting the supplied competition screenshots, auditing the dataset, planning, writing the TypeScript implementation, UI, tests, evaluation runner, CI and documentation. The entrant should personally inspect, run and explain the implementation before making the competition declaration.

| Decision | AI assistance | Check performed |
|---|---|---|
| Recommendations | Generated initial filter prototype and MiniLM ranking | Compared dish tags and checked the official example against four candidates |
| Ordering | Generated MCP handlers, account isolation and transaction logic | Ran the SDK client with separate identities, concurrent placement and invalid confirmations |
| Chat and UI | Generated patterns, optional structured OpenAI plan and React code | Ran local-mode desktop and mobile checkout and cancellation |
| Safety | Suggested stripping raw descriptions and explicit approval state | Tested closure, expiry, rejected budget edit, stale approval and double approval |
| Evaluation | Generated the scorer and inspected failures | Kept five unresolved official cases in the report |

Runtime local AI uses quantized MiniLM embeddings. The hosted model path requires a separate API key and has not been exercised. The model never receives the expected evaluation output. Review notes from the entrant should be added after hands-on verification.

## Phase 2

Codex implemented filter diagnostics, constrained meal comparison, separate approvals, UI cards, the evaluation runner and tests. It executed the official set in local MiniLM mode, then three more fresh trials and an additional challenge suite. The initial suite found dish searches incorrectly matching restaurant names. Dataset inspection identified 430 spice-zero records that the original default excluded. Both changes have regression coverage. Tests use simulated accounts and the local sandbox. Hosted model and microphone behaviour were outside the measured runs.
