# Twiggy Genie architecture

The UI, MCP service and commerce handlers share a single Express process. The chat orchestrator uses HTTP even on the same machine. This exercises the protocol used by external clients. The order simulator never charges or dispatches anything.

~~~mermaid
flowchart TD
    UI[React web app] -->|POST /api/chat| Agent[agent.ts]
    Agent -->|Optional structured interpretation| Model[OpenAI via AI SDK]
    Agent -->|SDK client with bearer| MCP[POST /mcp]
    Host[External MCP client] --> MCP
    MCP --> Guard[commerce.ts]
    REST[POST /api/tools/:name] --> Guard
    Guard -->|Eligible dishes only| Rank[MiniLM ranking]
    Guard --> DB[(Postgres)]
    DB --> SSE[GET /api/events]
    SSE --> UI
~~~

## Data model

| Table | Key | Stored data |
|---|---|---|
| accounts | generated id | Optional unique email, salted scrypt password digest, JSONB profile, cart, restrictions, version and preview |
| sessions | token hash | Account reference and expiry in milliseconds |
| purchases | order id | Account reference, creation time, cancellation flag, snapshot of items, price and ETA |
| invites | invitation hash | Owner and one-hour expiry |
| catalogue | R or D identifier | Versioned source records without raw restaurant descriptions |

The profile uses a text address for display. ETA uses provided coordinates or a city mean. No geocoding runs. Prices are integer INR and the simulation adds no fees. Parallel preparation uses maximum prep time plus rounded-up travel at 20 km/h over Haversine distance. Closing status uses is_open. Status advances every 15 seconds from the persisted placement time. Cancellation is terminal and permitted during the first two stages.

## Authorization and consistency

Every protected request resolves a bearer digest to an account. Tools take no owner argument. The evaluation endpoint creates a new isolated identity on every call. A group invite grants one add operation per request and no host read or checkout access. The guest and host profiles must both permit that item. The planner finds cheapest eligible portions at a common restaurant, and flags carts above the host cap.

The account row lock serializes cart and checkout writes. Edits increment the version and invalidate approval. Preview stores the hash of a random ID, the receipt digest and a five-minute expiry. Placement rechecks the receipt inside the transaction. Above ₹2,000, the first placement attempt returns a challenge. The agent waits for the next affirmative message. A successful transaction inserts an owned purchase and clears the cart and preview. A second concurrent attempt sees the empty cart. See test.ts and policy.ts.

## Agent boundaries and trade-offs

Structured extraction with an optional remote model or local patterns creates a search request. Raw descriptions never enter the model. Deterministic filters enforce profile restrictions and the constraints passed through the tools. MiniLM ranks remaining candidates by semantic similarity, rating and estimated time. The UI streams tool events and a templated response. It never displays internal reasoning. The optional cart widget reads the current cart through its host.

The web agent requires a fresh affirmative turn. A third-party bearer client can call tools independently, so possession of a preview ID proves access to the quote, not that a person read it. A real-money implementation would require authenticated out-of-band approval. No payments are supported.

The local database uses PGlite. DATABASE_URL selects external PostgreSQL. The fixed catalogue is loaded into memory to simplify search. Conversation candidates and pending chat approvals are process-local. Restarting requires a new chat review. Use one replica. Short demo sessions use browser local storage. Before handling real data, isolate web sessions in secure cookies, add distributed rate limits, account recovery, cleanup of expired demo accounts and a stronger origin and token policy. The hosted PostgreSQL path has not been integration-tested.

## Phase 2 • Meals and recovery

search_restaurants provides sequential count summaries for single-dish requests. With a meal field it filters eligible candidates first and compares pairs in meals.ts. The course assignment is an explicit heuristic. Spice preferences apply to the main. Allergen, availability and diet checks apply to both courses. Main and side must share a restaurant. This dataset has no mains in dessert restaurants, so the planner shows a two-order option with separate estimates and approval for each order. For a two-venue pair, fastest compares the larger of the two individual ETAs, excluding time between approvals. Monetary totals use the combined portion count.

The add_to_cart meal operation validates the proposed IDs and quantity against the latest account version. A same-venue pair is added atomically in the existing account transaction. A cross-venue plan stores split metadata beside the main, checks the second item again at preview and placement, and transfers it to a pending next suggestion when the first order commits. The remaining budget is capped at the original limit minus the first subtotal. The next suggestion is revalidated at staging. A cancellation, profile change or manual cart edit can invalidate it. A failed second checkout cannot roll back a previously approved first order.

The chat saves options for one follow-up in the current session. The recovery parser supports a named alternative, an ETA edit, changing quantity, a budget edit within the profile cap and mains only. Recovery does not directly place an order. Formatted tool results go to the UI. Read [Phase 2](PHASE2-WALKTHROUGH.md) for an example.
