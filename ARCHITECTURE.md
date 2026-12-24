# Twiggy Genie architecture

## Phase 10 · Who can change an order?

```mermaid
flowchart LR
  U[Authenticated chat] --> S[Ingredient and language checks]
  S --> Q{Proposed action}
  Q -->|Estimate| R[Read cart via MCP]
  R --> P[Calculate price and ETA in memory]
  Q -->|Change| E[Validate quantities and version]
  Q -->|Limit| L[Parse explicit constraints or hold]
  E --> M[Authenticated MCP tools]
  L --> M
  M --> B[PostgreSQL transaction]
  B --> C[Preview snapshot]
  C --> H[Explicit user approval]
  H --> V[Recheck before placement]
  A[External MCP client] --> M
```

[Simulation](src/agent/simulation.ts) validates a read-only plan with Zod and computes the hypothetical price from the current lines. A cart with conflicting restrictions, split courses or shared membership is excluded. The agent drops pending chat consent when answering a quote. A previously issued external approval for an unchanged cart follows its usual lifetime. [Portion plans](src/agent/portion-plan.ts) compare any stated final count to the relative change, reject conflicts and bind clarification and undo to version and session. [Budget normalization](src/agent/recovery.ts) resolves explicit reserve arithmetic before applying strict and inclusive bounds. [MiniLM spending warnings](src/agent/spending.ts) can request clarification or pause checkout. Only commerce code can set or tighten a real cap.

The `POST /api/taste` account setting accepts a catalogue dish ID and one of like, less or remove, or a reset with no ID. It is an authenticated UI setting outside the eight commerce tools. Under the account row lock, the server stores up to 40 distinct base names with their latest explicit vote. Reset clears votes and sets a receipt cutoff. Personalized search and usual-order lookup enforce the cutoff in SQL. [Ranking](src/commerce/taste.ts) uses recent delivered personal orders only after all hard catalogue filters. No raw conversation is needed. The client displays a point-in-time [check summary](web/Checks.tsx) from a successful restrict or preview response. The server never includes approval secrets in this panel.

## Phase 9 · Constraints across turns

```mermaid
flowchart TD
  U[Genie chat] --> N[Normalize and check ingredient concerns]
  N --> P{Request type}
  P -->|Edit| V[Typed portion plan]
  P -->|Condition| L[Extract price, ETA and exclusions]
  P -->|Meal comparison| G[Resolve host and guest requirements]
  P -->|Exact consent| C[Look up outstanding preview]
  V -->|No clear target| Q[Ask one question and dismiss approval]
  V -->|Resolved| M[Authenticated MCP tools]
  Q --> M
  L --> M
  G --> M
  C --> M
  E[External MCP client] --> M
  M -->|Compare| O[Filter eligible dishes and optimize]
  M -->|Change or place| B[Check cart version and enforce policy]
  B --> D[(PostgreSQL)]
```

- **Conversation state.** [src/agent/portion-plan.ts](src/agent/portion-plan.ts) stores a short-lived pending question or a reversible quantity change per session. The next reply resolves a specific line only if its cart version is still current. Reversing a quantity leaves safety constraints intact. State expires after two minutes and is unusable after a version change. Multi-replica deployments would need shared conversation state.
- **Checkout policy.** Restrictions are intersected with the saved rules. Unknown ingredients and unresolved conditional consent can persist as holds. A restriction changes the cart version and invalidates the stored approval. Clearing the basket removes order-specific limits. The user profile remains active.
- **Group meals.** The optional `friends` input to `search_restaurants` and the web comparison route share [the same planner](src/commerce/commerce.ts). [src/commerce/group-choice.ts](src/commerce/group-choice.ts) computes minimum total, minimum maximum ETA and highest mean dish rating with a total cap. A group comparison considers a complete new meal, separate from existing lines. It never places an order. Each person's budget and diet apply to their dish. Host constraints apply throughout.
- **Performance.** City and venue indexes reduce candidate scans. Concurrent equal FLAN-T5 hint requests share only the pending computation and discard the entry when it settles. Each authenticated request still validates its own basket. The health response contains aggregate counts. Session traces retain allowlisted categories and timing, without storing a prompt or a customer’s actual limits.
- **Verification.** The [walkthrough](docs/PHASE9-WALKTHROUGH.md) covers these choices and how to run the benchmarks.

## Phase 8 · Interpreting an edit

A user can contradict a previous choice. The new [walkthrough](docs/PHASE8-WALKTHROUGH.md) follows the request into the database.

~~~mermaid
flowchart TD
  T[User turn] --> N[Normalize language and corrections]
  N --> R{Ingredient concern?}
  R -->|Question| Q[Read tags and dismiss preview]
  R -->|Unclear risk| H[Persist checkout hold]
  R -->|Known rule| P[Apply constraints to existing cart or search]
  R -->|No| A{What is changing?}
  A -->|New request| S[Validate typed search and intent]
  A -->|Line edit| E[Quote replacement or quantity]
  A -->|Confirmation| C[Check outstanding preview]
  Q & H & P & S & E & C --> M[Authenticated MCP tools]
  M --> D[Commerce policy and PostgreSQL transaction]
~~~

- **Interpretation.** Explicit quantities, comparisons, dietary labels and exclusion phrases supply slots. The Hindi head uses hashed word and character features. The English head uses MiniLM embeddings and consults FLAN-T5 on low margins. Their outputs are advisory. Unknown words, unsupported edits and low confidence may require clarification. [src/agent/safety-intent.ts](src/agent/safety-intent.ts) can block ordering on a possible adverse reaction even when inference fails.
- **State.** [src/agent/cart-edits.ts](src/agent/cart-edits.ts) builds a proposal from a snapshot. Optional `replace_quantity` says how many old portions to remove. `quantity` counts new portions. The menu quote evaluates a copy. Selecting a proposal invokes an existing versioned cart tool. Concurrent writes, changed constraints and invalid portions can reject it. No ninth tool is required.
- **Capacity.** [src/agent/inference-pool.ts](src/agent/inference-pool.ts) gives each model four active slots and twelve queued callers. Slot acquisition times out after four seconds. The queue holds callbacks, and concurrent equal embedding requests can share work until completion. Both queues are process-local. Check `/health` for aggregate counts. Under saturation the original fallback paths still apply.
- **Evaluation.** Only bundled aggregate results appear under Eval → Experiments. The server caches the serialized report per release. Hosted measurements have a source revision. After a report-only release the running Git SHA differs from that of the measured code. No benchmark starts on a page view.

## Phase 7 decision path

`src/agent/agent.ts` coordinates the MCP tools. `src/agent/turn-policy.ts` proposes corrections and carries bounds between turns. `src/agent/interpret.ts` resolves catalogue terms, ambiguity and filters. `src/agent/intent.ts` combines explicit verbs with a trained MiniLM classifier and a bounded FLAN-T5 vote near the decision boundary. A strict schema checks the action and grounded slots. Direct staging requires a supported explicit order verb, a valid plan, an eligible dish, a fresh cart version and an empty cart. An inferred request may change the reply but cannot approve an order. `src/agent/checkout.ts` handles the separate review and confirmation exchange.

For an empty personal basket, certain eligible searches and choice prompts call the existing `add_to_cart` restriction operation. This writes tighter limits without adding a line. Active rules survive reloads and separate tokens for the same account until clearing or checkout. Failed searches leave the basket untouched. Their filters can follow the next request using session state, with an explicit replacement budget or ETA permitted within the persistent limits. Guest searches are read-only. Speculative swaps, meal comparisons and named-restaurant browsing do not create durable search limits.

The optional desktop adapter is an MCP client and a stdio server. Each process uses a fresh evaluation profile, reads the eight remote schemas and forwards calls to the same authenticated endpoint. A normal close attempts logout. No credentials are embedded in the generated config. The web agent controls its own yes/no exchange. With an independent MCP host the host must also elicit human approval before presenting the preview ID.

## Allergen clarification

[Dialogue normalization](src/agent/dialogue.ts) and [restriction parsing](src/agent/restrictions.ts) convert recognized Hindi and Hinglish disclosures into order exclusions. When an ingredient reference remains unclear, [the safety check](src/agent/safety-intent.ts) pauses the cart and asks about the ingredient. An ingredient lookup and a recognized dish request follow their own paths. Catalogue tags cannot establish cross-contact safety.

The pending exclusion lives in the account's [cart state](src/commerce/commerce.ts). It invalidates the preview and prevents checkout through every client. The immediate answer is bound to the chat session and cart version for two minutes. An affirmative answer can tighten restrictions only. A later explicit exclusion resolves the matching question, leaving unrelated holds intact. A fresh preview and separate approval are still required. See [the regression tests](tests/allergy-test.ts).

## Consent and replacements

Chat checks the original punctuation before using a normalized consent command. A question such as “yes?” and a refusal both use `add_to_cart` with operation `dismiss_preview`. Under the account lock this deletes the preview, including any second approval. A group host must still explicitly reopen guest edits.

Standalone food restrictions apply before a cart has lines. They live in the account's current order state, so another conversation, a reload or an MCP connection sees the same limits. A comparison search alone does not edit the basket.

For a named swap, `get_menu` takes the original dish and restaurant IDs, the new query and optional `allow_restaurant_change`. The server prices possible replacements on isolated copies of the basket. It tries the original restaurant first. It can offer a different venue for one personal line. Shared and split plans never transfer. For a paused cart, `hold.can_replace` enables a swap only when one personal line can be evaluated with known restrictions. The server requires the observed version and original quantity, then rechecks the whole basket under the lock. Any remaining conflict aborts the write. Selection triggers a new review.

## Order changes and approval invalidation

The agent separates broad searches from explicit changes to an active basket. For example, “Jain food, gluten free” searches the menu. “I am Jain” with a cart triggers the existing `add_to_cart` tool with operation `restrict`. The agent passes the version it read. A stale version fails before any edit.

Under the user row lock, the commerce layer tightens the constraints, advances the version and deletes the stored preview. It rechecks all lines, any linked dessert, the combined budget and ETA. A conflict produces a readable `hold` with a reason and affected dish IDs. The server permits removals, reductions or clear during the hold. It rejects both preview and placement. A later removal of the last line retains the updated limits for the replacement. Explicit clear or completed checkout resets them. A split dessert still carries its own limits into its separate review.

Known food exclusions on quantity changes are recorded before attempting the quantity edit. Otherwise a rejected edit could roll back the restriction. Unverified exclusions require clearing the order. No profile fields are changed by these actions. These safeguards apply to recognized chat changes and to restrictions actually sent by external clients.

## Grounded interpretation and two-item plans

[Understanding](src/agent/understanding.ts) embeds short food descriptions with the existing quantized MiniLM encoder. Each description maps to a catalogue name. A strong match needs 0.54 cosine similarity and a lead of 0.06. Below 0.43 the semantic selector abstains. In between, FLAN-T5 can vote among the four retrieved labels. It only supports a single suggested answer if the leading match has at least 0.48 similarity and a lead of at least 0.035. Closer candidates remain visible as alternatives. The score and margin are routing heuristics rather than probabilities. Edit distance handles small spelling errors in a limited vocabulary. Suggested names require clarification before search. A description supplies no ingredient or allergy evidence.

The eight MCP tools remain. `search_restaurants` accepts a `pair` of two named queries with separate quantities. Both searches use the profile, then [pair comparison](src/commerce/pairs.ts) groups results by restaurant and computes the cheapest, fastest and highest-rated eligible combinations. Each venue has 25 dishes. The ETA is the greater of the two independently calculated ETAs.

```json
{"pair":[{"query":"idli","quantity":2},{"query":"masala dosa","quantity":1}],"max_price":949,"allergens":["peanut"]}
```

On selection, `add_to_cart` with `operation: "pair"` takes `dish_id`, `quantity`, `companion_id`, `companion_quantity`, the returned `expected_version` and the same filters. The handler requires an empty basket. It stages both edits on a copy under the ordinary account lock. A failed second edit discards the copy. Only the completed basket is persisted, and checkout still needs a fresh preview and approval. External MCP clients must pass request-specific filters with the edit. The server enforces the stored profile on every path.

The [diagnostic tests](tests/feasibility.ts) compare both fixture formats and exercise real tool-mediated interactions. Their recorded comparisons are visible in Eval for explanation only. Expected answers never feed the live agent.

The UI, MCP service and commerce handlers share a single Express process. The chat orchestrator uses HTTP even on the same machine. This exercises the protocol used by external clients. The order simulator never charges or dispatches anything.

~~~mermaid
flowchart TD
    UI[React web app] -->|POST /api/chat| Agent[src/agent/agent.ts]
    Agent -->|Retrieve four canonical labels| Intent[MiniLM dish matching]
    Intent -->|Vote among known labels| Focus[FLAN-T5 Small]
    Agent -->|Extract ranking phrase| Focus
    Agent -->|Session timings| Trace[In-memory activity]
    Trace --> UI
    Agent -->|Optional structured interpretation| Model[OpenAI via AI SDK]
    Agent -->|SDK client with bearer| MCP[POST /mcp]
    Host[External MCP client] --> MCP
    MCP --> Guard[src/commerce/commerce.ts]
    REST[POST /api/tools/:name] --> Guard
    Guard -->|Eligible dishes only| Rank[MiniLM ranking]
    Guard --> DB[(Postgres)]
    DB --> SSE[GET /api/events]
    SSE --> UI
~~~

## Inference failure and observability

[The encoder](src/agent/rank.ts) and [decoder](src/agent/focus.ts) each allow four concurrent calls. Extra work degrades to keyword ranking or skips the vote. Failed model loads release their cached promise and retry after a five-second cooldown. Failed predictions use the existing search text. Neither fallback bypasses filters or order preview. A missing model file requires installation and restart. This process cannot recover from an OS out-of-memory kill by itself.

[Session activity](src/traces.ts) stores timings, status labels, similarity gaps, model and tool identifiers and error codes. GET and DELETE on `/api/traces` use the authenticated session key. The store excludes prompts, answers, arguments, order IDs and raw credentials. The process keeps up to 25 turns per session for one hour across at most 300 sessions. Logout clears the session. Replica-local data is lost on restart. The dashboard computes nearest-rank p95 of server processing time. The concurrent test measures client turn latency including a state read.

## Personal recommendations

A request with `personalized: true` retrieves up to ten completed, uncancelled, individual receipts for that user. [Preference scoring](src/commerce/taste.ts) gives five points for a repeat dish or two for a related cuisine, plus half a point for matching spice. Each order contributes once per feature. Divide by 1 + position / 4 with the latest receipt at position zero. The highest-ranked option for each dish comes before additional sizes and restaurant variants. Explicit sort preferences still take priority. Home city, exclusions, cap, travel time and other hard checks apply first. No model sees the receipt text.

## Data model

| Table | Key | Stored data |
|---|---|---|
| accounts | generated id | Optional unique email, salted scrypt password digest, JSONB profile, cart, restrictions, version and preview |
| sessions | token hash | Account reference and expiry in milliseconds |
| purchases | order id | Account reference, creation time, cancellation flag, snapshot of items, price and ETA |
| invites | invitation hash | Owner and one-hour expiry |
| model_usage | UTC day | Number of reserved cloud inference calls, shared across restarts |
| catalogue | R or D identifier | Versioned source records without raw restaurant descriptions |

The profile uses a text address for display. ETA uses provided coordinates or a city mean. No geocoding runs. Prices are integer INR and the simulation adds no fees. Parallel preparation uses maximum prep time plus rounded-up travel at 20 km/h over Haversine distance. Closing status uses is_open. Status advances every 15 seconds from the persisted placement time. Cancellation is terminal and permitted during the first two stages.

## Authentication request limits

[The middleware](src/auth-limit.ts) shares a 120-request, one-minute window across signup, login and evaluation token creation for each normalized IP. Chat still has a separate per-account limit. These counters live in a single process. Users behind one NAT can share an IP, and multiple replicas would need a shared counter.

Direct connections use the socket peer. Leave `TRUST_RAILWAY_EDGE=0` unless the only public entry is Railway's HTTPS edge and **every** private caller is trusted. Check for TCP proxies and other services before enabling it. For that isolated deployment, set `TRUST_RAILWAY_EDGE=1` in the Railway service and deploy. The platform must also supply `RAILWAY_SERVICE_ID`. The application discards the incoming forwarded chain, validates one edge-provided `X-Real-IP` and supplies that address to [Express with one trusted hop](https://expressjs.com/en/guide/behind-proxies/). Missing or malformed addresses fail closed on authentication routes.

[Railway's header reference](https://docs.railway.com/networking/public-networking/specs-and-limits) describes the client address. [Railway's explanation of ingress](https://station.railway.com/questions/asp-net-core-10-secure-forwarded-heade-506a954b) covers header replacement and the private-network exception. A header alone cannot establish that a request crossed the public edge. Disable this mode before allowing untrusted direct ingress. Run `npm run test:auth-limit` for direct and simulated edge tests. The test-only server echoes the selected address. The public app does not.

## Authorization and consistency

Every protected request resolves a bearer digest to an account. Tools take no owner argument. The evaluation endpoint creates a new isolated identity on every call. A group invite grants one add operation per request and no host read or checkout access. The guest and host profiles must both permit that item. The planner finds cheapest eligible portions at a common restaurant, and flags carts above the host cap.

The account row lock serializes cart and checkout writes. Edits increment the version and invalidate approval. Preview stores the hash of a random ID, the receipt digest and a five-minute expiry. Placement rechecks the receipt inside the transaction. Above ₹2,000, the first placement attempt returns a challenge. The agent waits for the next affirmative message. A successful transaction inserts an owned purchase and clears the cart and preview. A second concurrent attempt sees the empty cart. See tests/test.ts and tests/policy.ts.

## Agent boundaries and trade-offs

Structured extraction with an optional remote model or local patterns creates a search request. Raw descriptions never enter the model. Deterministic filters enforce profile restrictions and the constraints passed through the tools. MiniLM ranks remaining candidates by semantic similarity, rating and estimated time. The UI streams tool events and a templated response. It never displays internal reasoning. The optional cart widget reads the current cart through its host.

The web agent requires a fresh affirmative turn. A third-party bearer client can call tools independently, so possession of a preview ID proves access to the quote, not that a person read it. A real-money implementation would require authenticated out-of-band approval. No payments are supported.

The local database uses PGlite. DATABASE_URL selects external PostgreSQL. The fixed catalogue is loaded into memory to simplify search. Conversation candidates and pending chat approvals are process-local. Restarting requires a new chat review. Use one replica. Short demo sessions use browser local storage. Before handling real data, isolate web sessions in secure cookies, add distributed rate limits, account recovery, cleanup of expired demo accounts and a stronger origin and token policy. The PostgreSQL driver and a Neon database in Singapore passed integration tests. Pre-serialized JSON is bound as text and explicitly cast to JSONB. The Railway app streams authenticated snapshots over SSE. The earlier local tunnel is off. The app and claimed Neon project run in Singapore. The production image compiles the entry point with esbuild. ONNX memory sits outside the JavaScript heap, so the CI container also tests with a 470 MiB memory limit.

## Phase 2 • Meals and recovery

search_restaurants provides sequential count summaries for single-dish requests. With a meal field it filters eligible candidates first and compares pairs in src/commerce/meals.ts. The course assignment is an explicit heuristic. Spice preferences apply to the main. Allergen, availability and diet checks apply to both courses. Main and side must share a restaurant. This dataset has no mains in dessert restaurants, so the planner shows a two-order option with separate estimates and approval for each order. For a two-venue pair, fastest compares the larger of the two individual ETAs, excluding time between approvals. Monetary totals use the combined portion count.

The add_to_cart meal operation validates the proposed IDs and quantity against the latest account version. A same-venue pair is added atomically in the existing account transaction. A cross-venue plan stores split metadata beside the main, checks the second item again at preview and placement, and transfers it to a pending next suggestion when the first order commits. The remaining budget is capped at the original limit minus the first subtotal. The next suggestion is revalidated at staging. A cancellation, profile change or manual cart edit can invalidate it. A failed second checkout cannot roll back a previously approved first order.

The chat saves options for one follow-up in the current session. The recovery parser supports a named alternative, an ETA edit, changing quantity, a budget edit within the profile cap and mains only. Recovery does not directly place an order. Formatted tool results go to the UI. Read [Phase 2](docs/PHASE2-WALKTHROUGH.md) for an example.

## Phase 3 • Inference and failure handling

Only one chat turn per session runs at a time in the single Railway process. The browser checks for a final completion event and hides approval actions on interrupted streams. The account snapshot and event stream include a freshness marker while the chat approval matches the active quote. It contains the expiry and approval stage. The commerce transaction still verifies the actual secret, receipt and expiry. Hidden tabs suspend their live stream and fetch the current account before reconnecting. Inactive chat state is discarded after about an hour or on logout.

With no OpenAI key, the chat parser extracts explicit filters. For ordinary searches, src/agent/focus.ts generates up to twelve tokens using FLAN-T5 Small, then accepts an exact, bounded phrase from the request as a ranking hint. It rejects hints on negated requests. Unusable output keeps the original search text. The server filters first. MiniLM encodes the remaining candidate labels and ranks them against the hint. Commands like “yes” bypass generation and check application state.

With a key, the OpenAI provider can fill a structured search schema. Each attempt reserves a slot using an atomic PostgreSQL upsert. The default daily maximum is 150 attempts. A timeout, provider error or exhausted allocation falls back to local interpretation and produces a visible failure event. This is a request limit. Apply a separate provider spending limit before enabling any paid integration.

The health route runs a database query. The release check exercises a real search and asserts a successful model event, a similarity score and persisted state. The server deliberately forgets chat approvals after a restart. PostgreSQL retains the account, quote record, simulated orders and cart. Details and demo prompts are in [the Phase 3 guide](docs/PHASE3-WALKTHROUGH.md).

## Phase 4 • Conversation and group checkout

[src/agent/dialogue.ts](src/agent/dialogue.ts) normalizes supported Hindi phrases and digits before extracting constraints. Only exact full commands can signal consent. A chat session retains its current eligible shortlist, search parameters, page and cart version. The supported refinement commands change one preference or narrow filters. The server reruns the typed search and rejects selections against changed versions. Sorting applies before pagination. A comparison reads amounts and ETAs from the current selection.

[src/agent/rank.ts](src/agent/rank.ts) caches example vectors for three possible priorities. A preference question gets only a proposed sort order. A weak or ambiguous match asks for one clarification. The assistant cannot infer consent or a change in dietary requirements through vector similarity. This is a bounded conversational feature.

The host account stores allocations by private participant key. [src/commerce/commerce.ts](src/commerce/commerce.ts) derives the host remainder and participant subtotals from menu prices. Guest additions and checkout acquire the same PostgreSQL row lock. After acquiring it, the host state, invite owner, expiration and review lock are checked. Editing a group cart after review requires reopening guest access for further contributions. A group review locks additions. Reopening invalidates the active quote. A dismissed or interrupted chat never silently reopens guest edits. The host can remove a whole line. A guest allocation cannot be swapped into a different dish.

Speech recognition and readback use the browser APIs. Dictation only edits the message box. The server receives text. Voice services may process audio externally depending on the browser. The web client sends the displayed approval marker to guard against another tab replacing a review. The database transaction validates the actual confirmation independently.

## Phase 5 • Keeping constraints intact

A clarification retains the query filters and cart version. For “dosa please”, [src/agent/agent.ts](src/agent/agent.ts) identifies the selected dish and reinterprets extra conditions. [src/agent/dialogue.ts](src/agent/dialogue.ts) combines allergen tags, preserves the strongest dietary rule and keeps the tighter price or ETA. A restaurant ID is an additional filter, so searching a dish at a named restaurant cannot silently replace the dish constraint. The active shortlist is session-local. After a restart, start a new search.

[src/agent/recovery.ts](src/agent/recovery.ts) converts amounts to whole-rupee catalogue limits. “Under ₹120” gives ₹119. “Under ₹272.50” allows ₹272. [src/agent/restrictions.ts](src/agent/restrictions.ts) maps supported aliases to seven catalogue tags and declines unverified exclusions in recognized constructions. A known tag in a list cannot stand in for a second unknown tag. This is a bounded parser. It can miss unfamiliar wording and decline valid requests. Keep lasting restrictions in the profile. For external MCP clients, carry extra request-level restrictions from search through the addition.

[src/server.ts](src/server.ts) reads profile, cart and the latest twenty receipts with a session check in one SQL snapshot per event poll. The initial snapshot is sent as soon as the stream opens. A new poll starts three seconds after the previous one finishes. Only changed states generate data events. After five unchanged polls a comment keeps the stream open. Revoking a session ends its stream on the next check. This reduces traffic while retaining a small polling delay. One active tab still generates database work, so the browser suspends streaming in background tabs.

Vite's hashed assets receive immutable caching. HTML, account state and tokens use no-store. Tool calls stream during execution and the completed text flushes in phrases without a per-word delay. Bundled hosted evaluations record their source revision and are read once per process. [Phase 5 tests](tests/phase5.ts) assert user-visible choices as well as saved state. [Lifecycle tests](tests/lifecycle.mjs) compare pushed and directly queried order stages.

## Phase 6 • Order limits and history

[src/commerce/commerce.ts](src/commerce/commerce.ts) returns a limits object with the effective budget, remaining whole rupees, diet, exclusions and optional maximum minutes. Profile and order restrictions both apply. For a split meal, the combined amount is reserved for the remaining-budget display. Only the first checkout is staged. The second still needs a fresh approval. Older receipts can omit limits. The web client and [MCP card](web/cart-widget.mjs) consume this value instead of computing independent balances.

With usual=true, search selects only the first dish ID from the authenticated owner's latest delivered, uncancelled personal receipt, excluding shared and split receipts. The simulator marks a purchase delivered after 60 seconds. The dish is evaluated against current catalogue availability, profile, limits and any existing cart. A failed check yields no historical suggestion. No raw historical receipt is returned by search. The UI shortcut is derived from the most recent twenty receipts. The typed command can look further back.

[tests/check-live.mjs](tests/check-live.mjs) is a public, read-only deployment check. It allows cold-start retries. A year guard skips scheduled network checks after January 2027. This observes reachability and configured model status. The separate release suite runs inference and exercises the authenticated ordering path.
