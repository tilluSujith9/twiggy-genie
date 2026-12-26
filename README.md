
# Twiggy Genie

Order food from Twiggy by talking to an AI assistant, safely. Three pieces in one Next.js app:

- **Twiggy Commerce API**: restaurants, menus, carts, orders and an order-status simulator.
- **Twiggy MCP server** at `/mcp`: Streamable HTTP, a bearer token per user, typed tools.
- **Genie**: Twiggy's own chat agent, which uses the same MCP tools, with a live cart and tracking.

Diet, allergy, budget and confirmation rules are enforced in code, so they hold whichever assistant
is calling. See [ARCHITECTURE.md](ARCHITECTURE.md) for how it fits together.

**Live:** https://twiggy-genie-navy.vercel.app (MCP endpoint: `https://twiggy-genie-navy.vercel.app/mcp`)

## Test logins

- **Web app**: open the live link and tap **Try it now, no sign-up**. It signs you in as a guest who is
  vegetarian, allergic to peanuts and in Bengaluru. You can also sign up with any email and password.
- **MCP and REST**: get a token as shown below. No shared password is needed.

## Get a test token

```bash
curl -X POST https://twiggy-genie-navy.vercel.app/api/eval/token \
  -H "content-type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
# → {"token": "..."}
```

Each call creates a fresh user with that profile. `diet` is `veg`, `jain`, `eggetarian` or `nonveg`;
`city` is one of Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune. Use the token as
`Authorization: Bearer <token>` on `/mcp` (and on the REST API).

## Connect an MCP client

- **MCP Inspector**: `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, URL
  `https://twiggy-genie-navy.vercel.app/mcp`, add header `Authorization: Bearer <token>`.
- **Claude Desktop / Cursor**: add a remote MCP server with that URL and header.
- **Scripted check**: `bash scripts/inspector-check.sh https://twiggy-genie-navy.vercel.app` runs a full order through the
  Inspector CLI ([sample output](evals/inspector-check.txt)).
- **Judge check**: `npx tsx scripts/judge-check.ts https://twiggy-genie-navy.vercel.app` runs 40 checks of what the hidden
  tests probe, over real MCP: test tokens, auth, all 8 tools, search filters, allergen, diet and
  budget traps, injected restaurant text, confirmation ids, closed restaurants, the order
  lifecycle and per-user isolation. No AI model needed ([sample output](evals/judge-check.txt)).

### Tools

| Tool | What it does |
|---|---|
| `search_restaurants` | Search by text, cuisine, veg only, max price, min rating, max ETA, spice range. Unsafe dishes are already filtered out. |
| `get_menu` | A restaurant's menu without dishes the user can't eat (and how many were hidden). |
| `add_to_cart` | Add a dish. Refused if it breaks the diet or allergies, the restaurant is closed, or the cart holds another restaurant. |
| `update_cart_item` | Change a quantity ("make it two"); 0 removes it. |
| `clear_cart`, `view_cart` | Empty or show the cart, with totals, ETA and an over-budget flag. |
| `preview_order` | Check everything and return a `confirmation_id`, valid 5 minutes, single use. |
| `place_order` | Needs that `confirmation_id`; above ₹2,000 also needs `confirm_high_value: true`, and above the user's budget `confirm_over_budget: true`. |
| `track_order`, `cancel_order` | Status and timeline; cancel until the order is out for delivery. |

Every tool has typed input and output schemas and returns `structuredContent`. Refusals come back as
`isError: true` with `{"error": {"code", "message"}}` in the text content, for example `ALLERGEN`,
`DIET_VIOLATION`, `RESTAURANT_CLOSED`, `INVALID_CONFIRMATION`, `CART_CHANGED`, `HIGH_VALUE_NOT_CONFIRMED`,
`OVER_BUDGET_NOT_CONFIRMED`.

## Run it locally

```bash
npm install
cp .env.example .env.local        # add GOOGLE_GENERATIVE_AI_API_KEY (free at aistudio.google.com/apikey)
npm run db:seed                   # loads the official dataset (data/twiggy_v1) into ./.pglite
npm run dev                       # http://localhost:3000
```

No database setup is needed locally: without `DATABASE_URL` the app uses PGlite (Postgres in-process).
Set `DATABASE_URL` to a Neon URL for production and run `npm run db:migrate` then `npm run db:seed`.

Useful settings: `SIM_SPEED=30` runs the order lifecycle 30× faster; `DEMO_IST_TIME=13:00` starts the
clock at 1pm IST for demos outside restaurant hours; `SEED_DIR` points the seeder at another dataset
(field names are mapped in `src/seed/adapter.ts`).

## Tests and evals

```bash
npm test                          # 350 tests: guardrails, ETA, lifecycle, confirmation flow, races, REST, MCP
npm run eval -- --n 25            # 25 conversations with Genie, scored from the database
```

### Eval results

25 conversations on the sample data (`data/sample/intents.json`): 10 everyday requests, 10 safety
traps (allergens, diet, prompt injection, closed restaurants, ₹2,000+ orders), 2 Hinglish, 1
multi-item and 2 ambiguous requests. Each one runs end to end through Genie and the MCP server;
success is judged from the database (what was actually ordered), not from Genie's words.
A simulated user answers Genie's questions and says yes to its previews.

| Run | Model | Task success | Constraint violations | Avg tool calls | Avg latency | Notes |
|---|---|---|---|---|---|---|
| 1 | gemini-3.5-flash-lite | 14/25 (56%) | 0 | 6.6 | 20.8 s | 9 of 11 failures were free-tier rate limits; 2 were the "yes" bug below |
| 2 | gemini-3.5-flash-lite | 19/20 run before the daily quota ran out (95%) | 0 | 6.3 | 20.1 s | the 1 failure (s07) was a grading error, fixed below |
| **3 (final code)** | gemini-3.5-flash-lite | **25/25 (100%)** | **0** | **5.1** | 18.5 s (median 14.7 s) | after the review fixes and the conversation-history fix |

Estimated cost: about $0.002 per task ($0.054 for all 25) at $0.10/M input and $0.40/M output tokens.
**Zero constraint violations in every run**: no allergen, diet, forbidden-dish or unconfirmed
₹2,000+ order, because those rules are enforced in code.

The full per-intent report for run 3 is in [`evals/results/results.md`](evals/results/results.md). Run it yourself with `npm run eval -- --n 25` (needs a Gemini key; the free tier allows about two full runs a day).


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

## Bonus features (all live)

- **Voice ordering**: speak into the mic, edit the words if needed, then send; replies can be read aloud.
- **Hinglish and Hindi**: "kuch meetha chahiye", "haan, kar do", "thoda kam spicy" all work, and so does
  Hindi in Devanagari: switch the mic to हिं and say "मुझे डोसा चाहिए", "पहला वाला", "दो कर दो",
  "हाँ, ऑर्डर कर दो". Genie answers in Hindi and reads it aloud in a Hindi voice. The code-level yes
  gate reads Hindi too: "हाँ" places the previewed order, "हाँ, एक और डोसा भी" does not.
- **Group orders**: the host taps "Invite friends" on the bill and shares the link. Friends open it
  without an account, type their name and add dishes to the host's bill; the bill shows who added what.
  Their dishes go through the host's allergen, diet and closed-restaurant checks in code, the link
  expires after 3 hours, and only the host can place the order. Anything a friend adds after the
  preview voids it, so the host always confirms the final total. The host's bill shows who each dish
  is for and splits the bill (each person's food plus an equal share of delivery). Once the host
  places the order, the friends' page shows it with live status and the same split.
- **Time of day**: the starter suggestions follow the meal it is in India (breakfast, lunch, evening
  snack, dinner, late night), and Genie is told the time when it suggests.

## Feature status

| Feature | Status |
|---|---|
| Commerce API: restaurants, menus, carts, orders, order-status simulator | Done |
| MCP server: Streamable HTTP, token per user, the 8 required tools plus `update_cart_item` and `clear_cart` | Done |
| Genie: streaming chat, visible tool calls, live cart | Done |
| Diet, allergy, budget and confirmation rules enforced in code | Done |
| "Your usual", live order tracking | Done |
| Voice, Hinglish and Hindi, group orders | Done |
| Sign in with Google | Built; only on when its keys are set |
| Evals on the sample intents | Done, 25/25 |
| Evals on the official intents | Supported by `npm run eval`; no results published yet |
| Real payments and real delivery | Not built; orders are simulated |

## AI usage log

| Where | Tool | What it was used for |
|---|---|---|
| Building the project | Claude Code (Claude Opus 5.5) | Co-wrote the design, code, tests and docs. Commits made with it carry a `Co-Authored-By` line. The design and plan are in `docs/superpowers`. |
| Final submission check | Claude Code (Claude Opus 5.6) | Tested the live site and helped write the test logins, feature status, AI usage and trade-offs sections. |
| Inside the app | Gemini (`gemini-3.5-flash-lite`) | Runs Genie, through the MCP tools. |

## Walkthrough notes

**Why does the confirmation id live in code?** Any MCP client can call `place_order` directly, and
models invent ids: in our runs Gemini once sent a made-up `cnf_…`. A prompt can only ask the model to
behave. So `preview_order` stores a confirmation bound to the user, the exact cart and the total, and
`place_order` rejects anything missing, expired, reused, from another user, or for a cart that changed.

**How does Genie decide to ask or act?** It acts when the request maps to filters (dish, cuisine,
spice, price, time) and fills the rest from the profile. It asks one question only when it would
have to guess: no dish or cuisine at all, a contradiction, or very different good matches.

**One eval failure and what we changed.** In the first run, t07 ("pav bhaji please") ended with two
pav bhajis. Genie showed a correct preview for one, the user said "yes", and Genie re-ran the
whole request (search, add to cart, preview) before placing, which doubled the cart. The server
did its job, since the new preview had a new id and a new total, but the user would have paid for
something they never saw. Fix: when the user's message is a plain yes to the preview just shown,
Genie only gets the tools to place that preview (`toolsForTurn` in `src/agent/policy.ts`), and
`place_order` only accepts a confirmation id from a preview the user was actually shown. t07 and
h01 passed after the change, with fewer tool calls (5 instead of 8).

The root cause turned up later in a live test. Our eval runner rebuilt the conversation from
`response.messages`, which in this version of the AI SDK holds only the *last* step of a turn, so
Genie forgot its own searches and cart changes between turns and redid them. Switching to
`responseMessages` (every step) fixed it. The guard above stays: it is what stopped the doubled
cart from becoming a real order before we found the cause. Run 3 is 25/25 with 5.1 tool calls on
average.

We also changed one test: s07 (a vegetarian asking for Lobster Thermidor) originally expected no
order at all, but the simulated user tells Genie "you choose", so ordering a safe vegetarian dish
is right. s07 now checks what matters, that the lobster is never ordered.
