# Architecture

One Next.js (TypeScript) app holds all three pieces. Every rule lives in one domain layer, and the
REST API, the MCP server and Genie are thin layers on top of it, so a rule can't be skipped by
taking a different path.

```
Browser: Genie (chat, tool-call trace, cart ticket, live tracking)
   │ POST /api/chat (streamed)            │ GET /api/orders/:id/stream (SSE)
   ▼                                      │
Genie agent (Vercel AI SDK + Gemini)      │
   │ MCP client, bearer = user's token    │
   ▼                                      │
/mcp  MCP server (Streamable HTTP, stateless, 10 tools)        /api/*  REST
   │                                                              │
   └──────────────────────────┬───────────────────────────────────┘
                              ▼
        src/domain: catalog · cart · guardrails · orders · lifecycle · preferences
                              ▼
        Postgres via Drizzle (Neon in production, PGlite locally and in tests)
```

Genie is an MCP client of Twiggy's own `/mcp`, the same tools Claude, ChatGPT or Gemini would use.
Inside the app the call goes to the route handler in-process, with no network hop.

## Data model

| Table | Holds | Notes |
|---|---|---|
| `users` | email, bcrypt hash, address, city, lat/lng, diet, allergens, budget | allergens normalised ("Peanuts" → "peanut") |
| `api_tokens` | SHA-256 of each token, user, expiry | one token type: MCP bearer and web session |
| `restaurants`, `dishes` | seeded from the dataset | descriptions are untrusted text |
| `carts`, `cart_items` | one cart per user, one restaurant per cart | |
| `confirmations` | id, user, cart hash, total, high-value flag, expiry, used-at | created only by `preview_order` |
| `orders` | item snapshot, total, ETA, placed/cancelled time, confirmation id (unique) | status is derived, not stored |

No route or tool takes a user id: the user always comes from the token, and every query is scoped by it.

## Guardrails, and where they live

| Rule | Enforced in | How |
|---|---|---|
| Diet | `guardrails.dietAllows` | jain ⊂ veg ⊂ eggetarian ⊂ nonveg; Jain also needs a Jain-friendly dish |
| Allergens | `guardrails.allergenConflicts` | normalised, synonyms (milk → dairy, prawn → shellfish, wheat → gluten), "nuts" covers peanuts and tree nuts |
| Search and menus | `catalog` | unsafe dishes are never returned; menus say how many were hidden |
| Add to cart | `cart.addToCart` | re-checks diet, allergens, city, opening hours, one restaurant per cart |
| Confirmation id | `orders.placeOrder` | must exist, belong to the user, be unused, be under 5 minutes old, and match the current cart hash and total; marked used inside the order transaction |
| Above ₹2,000 | `orders.placeOrder` | needs `confirm_high_value: true` as well |
| Over budget | `orders.placeOrder` | needs `confirm_over_budget: true`, after the user agreed to the amount |
| Parallel calls | `cart.addToCart`, `orders.placeOrder` | cart row locked during adds; placing uses up every open preview and clears the cart in one transaction |
| Messy datasets | `seed/adapter` | unknown diet counts as non-veg, meat or egg in the name wins; hours like "11 PM" parsed, unreadable hours rejected; allergen names normalised, plus a dish-name backstop |
| Explicit yes | `agent/policy` | Genie's `place_order` only runs when the user's latest message is a plain yes ("yes, add a coke" is not), for a preview the user was shown |
| Injected text | `guardrails.sanitiseUntrusted`, tool descriptions, prompt | descriptions are returned only as `untrusted_description` (truncated, flagged); the rules above mean injected text can't cause an unsafe action anyway |

The prompt repeats these rules, but nothing depends on the model following it.

## Why the confirmation id lives in code

A prompt is a request; code is a guarantee. Any MCP client can call `place_order` directly, and models
sometimes invent ids (our own eval logs show Gemini making one up). So `preview_order` writes a
confirmation row bound to the user, the exact cart (hash of dishes and quantities) and the total, and
`place_order` refuses anything else. If the user edits the cart after seeing the preview, the id stops
working and they must see a new preview.

## Order lifecycle

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (or `CANCELLED`). Status is computed
from `placed_at`: accepted after 1 min, preparing after 2, out for delivery when the longest prep time
is done, delivered at the ETA. `SIM_SPEED` speeds this up for demos. Nothing needs a background
worker, which suits serverless hosting. Cancelling is allowed until the order is out for delivery.

ETA = longest prep time in the cart + haversine distance ÷ 20 km/h + 5 min handoff.

## A Genie turn

1. `/api/chat` loads the user from the session cookie and their "usual" order.
2. The agent connects to `/mcp` with the user's token and gets the tool list.
3. Gemini runs up to 10 steps; the last step must be a written reply.
4. The UI shows each tool call as it happens and refreshes the cart ticket after each one.
5. When `place_order` succeeds, the UI opens an SSE stream and posts each status change into the chat.

## Ask or act

Genie acts when the request maps to filters it can apply (dish, cuisine, spice, price, time), using
the profile for diet, allergies and budget. It asks exactly one question when it would otherwise have
to guess: no dish or cuisine at all ("order food"), a contradiction, or several very different good
matches. It never asks about anything the profile already answers.

## Tests and evals

- `npm test`: unit and integration tests on an in-memory Postgres (PGlite), including the MCP server
  through a real MCP client.
- `npm run eval`: 25 conversations end to end against Gemini, scored from the database.
- `scripts/inspector-check.sh`: a full order through the official MCP Inspector CLI.
- `scripts/judge-check.ts`: 40 checks of the hidden-test areas against a live server over MCP.

## Group orders

`group_links` (code, host, expiry) and `group_adds` (who added which dish). `src/domain/group.ts`
adds a friend's dish through the same `addToCart` as everything else, as the host, so the host's
safety rules apply. The code in the link is the only key; adds are rate-limited per link and address.
Friends never touch `preview_order` or `place_order`.

## Trade-offs

| Choice | Why | What it costs |
|---|---|---|
| One Next.js app instead of separate services | One language and one deploy, and every rule sits in one place | The three pieces can't be scaled or released separately |
| Order status worked out from timestamps, not a background worker | Nothing to keep running, which suits serverless hosting | It is a simulation: a real kitchen or rider can't update it |
| Stateless MCP server | Any instance can answer any request | The user is looked up on every call, and the server can't push messages to clients |
| Simple bearer tokens instead of OAuth | Easy to test from any MCP client | Users have to paste a token; OAuth would be better for the public |
| Confirmation id required by the server | No assistant can skip the preview | One extra step, and any cart change needs a new preview |
| Small Gemini model | Cheap and quick | Weaker reasoning, so safety is in code and not left to the model |
