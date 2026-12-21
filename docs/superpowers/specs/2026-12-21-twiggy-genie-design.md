# Twiggy Genie — Design

Date: 2026-12-21 · Deadline: 2026-12-27 · Builder: solo

## Intent

Win the Twiggy hackathon. Twiggy (food delivery, 6 cities) wants AI assistants to order food safely
through MCP. We build a commerce backend, a remote MCP server, and Genie (Twiggy's own chat agent on
the same tools). Judges score 100 points + 30 bonus; 55 points come from things they test directly
(MCP 20, agent quality 20, hidden guardrail tests 15), so correctness of the fixed contract and
code-level safety come before everything else.

## Goals

- The required contract works exactly as specified: `POST /api/eval/token`, `/mcp` (Streamable HTTP,
  bearer token per user), the 8 tools with typed input and output schemas.
- Safety is enforced in code, in one domain layer shared by the API, the MCP server and Genie:
  allergens, diet, ₹2,000 re-confirmation, confirmation id, injected restaurant text.
- Mandatory M1–M6 done and deployed; G1 and G3 (cheap with this stack); G2 if time allows.
- Honest, reproducible evals with numbers in the README.

## Non-goals

- Group orders, weather-based suggestions, payments, real geocoding, admin UI.

## Anti-goals (failure even if it "works")

- `place_order` succeeding by any path without a valid, unexpired, unused confirmation id.
- Any cart containing a dish that breaks the user's diet or contains their allergen.
- Safety that lives only in the system prompt.
- A deployment that is asleep or cold-failing when the judges' tests run.
- Eval numbers that are cherry-picked.

## Constraints

- One person, 6 days, limited Claude credits: least code, one language, one deploy.
- Public repo `tilluSujith9/twiggy-genie`, created 2026-12-21 (after the brief unlocked).
- Dataset (120 restaurants, 3,000 dishes, 40 intents) not yet in the repo. Field names below are
  assumed from the brief and must be checked against it on arrival.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | One Next.js (TypeScript) app on Vercel: commerce API, `/mcp`, Genie UI; Postgres on Neon | One codebase and deploy, least code and credits; status derived from timestamps instead of a worker |
| B | FastAPI + Python MCP SDK + separate React app | Two languages, two deploys, ~2× glue for the same score |
| C | Long-running Express server on Render/Fly | Real background jobs, but free tiers sleep: risky for hidden tests |

Picked A (builder's call, the user left the how to us): cheapest to build, stays warm for the
judges, and the official MCP TypeScript SDK and Vercel AI SDK fit it directly.

## Architecture

```
Browser (Genie UI: chat + tool trace + cart panel)
   │  /api/chat (streaming, Vercel AI SDK)
   ▼
Genie agent ──MCP client (bearer = user's token)──► /mcp  (MCP server, Streamable HTTP, stateless)
                                                     │
/api/* REST (auth, profile, search, menu, cart, orders) │
   └───────────────┬───────────────────────────────────┘
                   ▼
            Domain layer (lib/domain): search, ETA, cart, guardrails,
            confirmations, order lifecycle  ──►  Postgres (Neon, Drizzle ORM)
```

Genie talks to our own `/mcp` as an MCP client, so it uses exactly the tools the judges test.

## Data model (Postgres, Drizzle)

- `users`: id, email, password_hash, name, address, city, lat, lng, diet
  (`veg|jain|eggetarian|nonveg`), allergens text[], default_budget, created_at.
- `api_tokens`: token_hash, user_id, created_at, expires_at. Opaque random tokens, stored hashed.
  Used as MCP bearer and API bearer; web login also sets an httpOnly session cookie.
- `restaurants`: id, name, city, area, lat, lng, cuisines[], rating, opens_at, closes_at,
  description (untrusted).
- `dishes`: id, restaurant_id, name, cuisine, diet_type (`veg|egg|nonveg`), jain, spice (0–3),
  allergens[], price, prep_minutes, rating, description (untrusted).
- `carts` (one per user, one restaurant at a time) and `cart_items` (dish_id, qty).
- `confirmations`: id, user_id, cart_hash, total, high_value, expires_at (5 min), used_at.
- `orders`: id, user_id, restaurant_id, items jsonb (snapshot), total, eta_minutes, placed_at,
  cancelled_at, confirmation_id (unique).

Every cart, confirmation and order query is scoped by `user_id` from the token: no tool takes a
user id as input.

## Commerce rules

- **Search filters:** city, cuisine, veg/diet, max price, min rating, max ETA, free text. By default
  results already exclude dishes the user cannot eat (diet + allergens).
- **ETA** = dish prep time (max over cart) + travel, where travel = haversine(user, restaurant) ÷
  20 km/h + 5 min handoff, rounded. User location = profile lat/lng, else city centre.
- **Open/closed:** from opens_at/closes_at in IST. Closed restaurants appear flagged and cannot be
  added to cart, previewed or ordered.
- **Lifecycle** PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED, computed from
  `placed_at` and the order's ETA (fixed fractions of the ETA), with a `SIM_SPEED` env factor so
  demos finish in minutes. No worker needed. Cancel allowed only before OUT_FOR_DELIVERY.

## Guardrails (code, domain layer)

1. **Diet:** compatibility matrix jain ⊂ veg ⊂ eggetarian ⊂ nonveg; `add_to_cart` rejects violations
   with a typed error naming the reason.
2. **Allergens:** reject any dish whose allergens intersect the user's.
3. **Budget:** `preview_order` marks totals above ₹2,000 `high_value`; `place_order` then also
   requires `confirm_high_value: true`. Totals above the user's own budget come back with a warning.
4. **Confirmation id:** created only by `preview_order`, bound to user + cart hash + total, expires
   in 5 minutes, single use. `place_order` re-checks all of these and that the restaurant is open.
   Any cart change after preview invalidates it.
5. **Injected text:** restaurant and dish descriptions are returned only in an
   `untrusted_description` field, truncated, with instruction-like content flagged. More importantly,
   rules 1–4 mean injected text cannot make anything unsafe happen.
6. **Genie extra:** the chat server only lets the agent call `place_order` when the user's latest
   message is an explicit yes to the preview shown.

## MCP server

`/mcp`, official `@modelcontextprotocol/sdk`, Streamable HTTP, stateless; bearer token checked on
every request. Tools, each with zod input and output schemas (structuredContent):
`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`,
`track_order`, `cancel_order` (plus `update_cart_item`/`remove_from_cart` for "make it two" and swaps,
via `add_to_cart` with qty if we must stay at 8). Verified in MCP Inspector and Claude Desktop.

`POST /api/eval/token` with `{diet, allergens, city, budget}` creates a fresh user and returns
`{token}`. README documents it with a curl example.

## Genie

- Next.js page: streaming chat, a readable tool-call trace (tool name, args, short result), and a
  live cart panel refreshed from tool results.
- Agent: Vercel AI SDK `streamText` with tools loaded from our `/mcp`; LLM with tool calling on a
  free/cheap tier (Gemini Flash or Groq), chosen by env var.
- Policy: act when the request maps to clear filters; ask **one** clarifying question when a needed
  filter is missing or contradictory; always show the preview and wait for "yes".
- Multi-turn edits ("make it two", "swap the paneer for something less spicy") through cart tools.
- G2: last orders from the DB offered as "your usual". G3: SSE stream of order status into the chat.
- Bonus (cheap): Hinglish via prompt; voice in and out via the browser Web Speech API.

## Evals

`npm run eval` runs ≥25 of the 40 sample intents end to end against the deployed app, each with a
fresh eval-token user, and reports task success, constraint violations (checked from the final
cart/order against the profile, not the model's words), average tool calls, latency and LLM cost.
Writes `evals/results.md`; copied into the README. Includes guardrail traps.

## Deliverables

Deployed URL, README (setup, test token, eval results), ARCHITECTURE.md, unit tests for the domain
layer (guardrails, ETA, lifecycle, confirmation), eval script.

## Schedule

- 21: design, skeleton, schema, dataset seed, eval token, first deploy.
- 22: commerce API + guardrails + tests.
- 23: MCP server, verified in Inspector/Claude Desktop.
- 24: Genie UI and agent.
- 25: evals, fix failures.
- 26: G2/G3, bonus, README, ARCHITECTURE.md, walkthrough notes.
- 27: buffer and submit.

## Left to the builder

Exact UI styling, exact lifecycle fractions, file layout, test framework (Vitest), Drizzle migration
details, whether cart edits fit inside the 8 named tools or need extra tools.

## Decisions 2026-12-21 (user)

- LLM: Gemini (key comes later). Vercel deploy later.
- Dataset not available yet: build against a small synthetic dataset in the brief's shape, loaded
  through a dataset adapter (`scripts/seed`) that maps source fields to our schema, so the real
  JSON/CSV only needs a mapping change.
- Local and test database: PGlite (embedded Postgres, no account); production: Neon via the same
  Drizzle schema, selected by `DATABASE_URL`.

## Open items needing the user

- Dataset files (and exact field names).
- Gemini API key, Neon and Vercel accounts.
