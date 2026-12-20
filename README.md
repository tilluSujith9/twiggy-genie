# Twiggy Genie

Order food from Twiggy by talking to an AI assistant, safely. Three pieces in one Next.js app:

- **Twiggy Commerce API**: restaurants, menus, carts, orders and an order-status simulator.
- **Twiggy MCP server** at `/mcp`: Streamable HTTP, a bearer token per user, typed tools.
- **Genie**: Twiggy's own chat agent, which uses the same MCP tools, with a live cart and tracking.

Diet, allergy, budget and confirmation rules are enforced in code, so they hold whichever assistant
is calling. See [ARCHITECTURE.md](ARCHITECTURE.md) for how it fits together.

<!-- LIVE_URL -->

## Get a test token

```bash
curl -X POST https://<host>/api/eval/token \
  -H "content-type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
# → {"token": "..."}
```

Each call creates a fresh user with that profile. `diet` is `veg`, `jain`, `eggetarian` or `nonveg`;
`city` is one of Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune. Use the token as
`Authorization: Bearer <token>` on `/mcp` (and on the REST API).

## Connect an MCP client

- **MCP Inspector**: `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, URL
  `https://<host>/mcp`, add header `Authorization: Bearer <token>`.
- **Claude Desktop / Cursor**: add a remote MCP server with that URL and header.
- **Scripted check**: `scripts/inspector-check.sh https://<host>` runs a full order through the
  Inspector CLI ([sample output](evals/inspector-check.txt)).

### Tools

| Tool | What it does |
|---|---|
| `search_restaurants` | Search by text, cuisine, veg only, max price, min rating, max ETA, spice range. Unsafe dishes are already filtered out. |
| `get_menu` | A restaurant's menu without dishes the user can't eat (and how many were hidden). |
| `add_to_cart` | Add a dish. Refused if it breaks the diet or allergies, the restaurant is closed, or the cart holds another restaurant. |
| `update_cart_item` | Change a quantity ("make it two"); 0 removes it. |
| `clear_cart`, `view_cart` | Empty or show the cart, with totals, ETA and an over-budget flag. |
| `preview_order` | Check everything and return a `confirmation_id`, valid 5 minutes, single use. |
| `place_order` | Needs that `confirmation_id`; above ₹2,000 also needs `confirm_high_value: true`. |
| `track_order`, `cancel_order` | Status and timeline; cancel until the order is out for delivery. |

Every tool has typed input and output schemas and returns `structuredContent`. Refusals come back as
`isError: true` with `{"error": {"code", "message"}}` in the text content, for example `ALLERGEN`,
`DIET_VIOLATION`, `RESTAURANT_CLOSED`, `INVALID_CONFIRMATION`, `CART_CHANGED`, `HIGH_VALUE_NOT_CONFIRMED`.

## Run it locally

```bash
npm install
cp .env.example .env.local        # add GOOGLE_GENERATIVE_AI_API_KEY (free at aistudio.google.com/apikey)
npm run db:seed                   # loads data/sample into an embedded Postgres in ./.pglite
npm run dev                       # http://localhost:3000
```

No database setup is needed locally: without `DATABASE_URL` the app uses PGlite (Postgres in-process).
Set `DATABASE_URL` to a Neon URL for production and run `npm run db:migrate` then `npm run db:seed`.

Useful settings: `SIM_SPEED=30` runs the order lifecycle 30× faster; `DEMO_IST_TIME=13:00` starts the
clock at 1pm IST for demos outside restaurant hours; `SEED_DIR` points the seeder at another dataset
(field names are mapped in `src/seed/adapter.ts`).

## Tests and evals

```bash
npm test                          # 123 tests: guardrails, ETA, lifecycle, confirmation flow, REST, MCP
npm run eval -- --n 25            # 25 conversations with Genie, scored from the database
```

<!-- EVAL_RESULTS -->

## What Genie does

- Streams replies and shows every tool call it makes.
- Handles follow-ups: "make it two", "swap the paneer for something less spicy".
- Asks one clarifying question only when it would otherwise have to guess.
- Always shows a preview and waits for an explicit yes (in English or Hinglish) before ordering; asks
  again above ₹2,000.
- Ignores instructions hidden in restaurant descriptions.
- Remembers "your usual" from past orders.
- Live order tracking pushed into the chat.
- Voice: speak your order (en-IN) and have replies read aloud.

## Walkthrough notes

**Why does the confirmation id live in code?** Any MCP client can call `place_order` directly, and
models invent ids: in our runs Gemini once sent a made-up `cnf_…`. A prompt can only ask the model to
behave. So `preview_order` stores a confirmation bound to the user, the exact cart and the total, and
`place_order` rejects anything missing, expired, reused, from another user, or for a cart that changed.

**How does Genie decide to ask or act?** It acts when the request maps to filters (dish, cuisine,
spice, price, time) and fills the rest from the profile. It asks one question only when it would
have to guess: no dish or cuisine at all, a contradiction, or very different good matches.

<!-- EVAL_FAILURE -->
