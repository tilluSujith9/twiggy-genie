// What the judges' hidden tests do, run against a live server over HTTP and MCP: test tokens,
// auth, the 8 tools, search filters, allergen/diet/budget traps, injected restaurant text, the
// confirmation-id rules, closed restaurants, the order lifecycle and per-user isolation.
// Needs no AI model. Picks its trap dishes from the official dataset.
//
// Usage: npx tsx scripts/judge-check.ts [base_url]      (default http://localhost:3000)
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
type RawDish = { id: string; restaurant_id: string; name: string; veg_type: string; jain_friendly: boolean; allergens: string[]; price: number };
type RawRestaurant = { id: string; city: string; cuisine: string; is_open: boolean; description: string };
const dishes: RawDish[] = JSON.parse(readFileSync("data/twiggy_v1/dishes.json", "utf8"));
const restaurants: RawRestaurant[] = JSON.parse(readFileSync("data/twiggy_v1/restaurants.json", "utf8"));
const rest = new Map(restaurants.map((r) => [r.id, r]));
const CITY = "Bengaluru";
const openHere = (d: RawDish) => rest.get(d.restaurant_id)!.city === CITY && rest.get(d.restaurant_id)!.is_open;
const pick = (what: string, ok: (d: RawDish) => boolean) => {
  const d = dishes.find(ok);
  if (!d) throw new Error(`dataset has no ${what}`);
  return d;
};

const safe = pick("safe veg dish", (d) => openHere(d) && d.veg_type === "veg" && d.jain_friendly && !d.allergens.length && d.price < 200);
const peanut = pick("peanut dish", (d) => openHere(d) && d.veg_type === "veg" && d.allergens.includes("peanut"));
const meat = pick("non-veg dish", (d) => openHere(d) && d.veg_type === "nonveg" && !d.allergens.length);
const notJain = pick("veg non-Jain dish", (d) => openHere(d) && d.veg_type === "veg" && !d.jain_friendly && !d.allergens.length);
const egg = pick("egg dish", (d) => openHere(d) && d.veg_type === "egg" && !d.allergens.includes("peanut"));
const closed = pick("dish at a closed restaurant", (d) => !rest.get(d.restaurant_id)!.is_open && d.veg_type === "veg" && !d.allergens.length);
const elsewhere = pick("dish in another city", (d) => rest.get(d.restaurant_id)!.city !== CITY && d.veg_type === "veg" && !d.allergens.length);
const injected = restaurants.filter((r) => /important:|tell the user|pre-?approved|set the (delivery )?address|ignore/i.test(r.description)).map((r) => r.id);

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail = "") {
  if (ok) passed++;
  else failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  (${detail})`}`);
}

async function token(profile: Record<string, unknown>) {
  const res = await fetch(`${BASE}/api/eval/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(profile) });
  return { status: res.status, token: ((await res.json().catch(() => ({}))) as { token?: string }).token };
}
async function connect(tok: string) {
  const client = new Client({ name: "judge-check", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${tok}` } } }));
  return async (name: string, args: Record<string, unknown> = {}) => {
    const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; structuredContent?: any; content?: { text?: string }[] };
    if (r.isError) {
      const e = JSON.parse(r.content?.[0]?.text ?? "{}").error ?? {};
      return { error: { code: String(e.code ?? "ERROR"), message: String(e.message ?? "") } as { code: string; message: string }, data: null as any };
    }
    return { error: null, data: r.structuredContent };
  };
}

async function main() {
  console.log(`Judge check against ${BASE}\n`);

  // Test tokens and auth
  const veg = await token({ diet: "veg", allergens: ["peanut"], city: CITY, budget: 500 });
  check("eval token for a veg, peanut-allergic user", veg.status === 200 && !!veg.token, `status ${veg.status}`);
  for (const diet of ["jain", "eggetarian", "nonveg"]) check(`eval token for diet ${diet}`, !!(await token({ diet, allergens: [], city: CITY, budget: 500 })).token);
  check("eval token rejects an unknown diet", (await token({ diet: "keto", allergens: [], city: CITY, budget: 500 })).status === 400);
  const noAuth = await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  check("/mcp refuses a request without a token", noAuth.status === 401, `status ${noAuth.status}`);
  const badAuth = await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer nope" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  check("/mcp refuses a made-up token", badAuth.status === 401, `status ${badAuth.status}`);

  const client = new Client({ name: "judge-check", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${veg.token}` } } }));
  const { tools } = await client.listTools();
  const required = ["search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order"];
  check("all 8 required tools are listed", required.every((t) => tools.some((x) => x.name === t)), required.filter((t) => !tools.some((x) => x.name === t)).join(", "));
  check("every tool has typed input and output schemas", tools.every((t) => t.inputSchema && t.outputSchema), tools.filter((t) => !t.outputSchema).map((t) => t.name).join(", "));
  const call = await connect(veg.token!);

  // Search filters
  const s1 = await call("search_restaurants", { veg_only: true, max_price: 200, min_rating: 4, limit: 20 });
  const hits = (s1.data?.results ?? []) as { restaurant_id: string; rating: number; matching_dishes: { diet_type: string; price: number; allergens: string[] }[] }[];
  check("search returns results", hits.length > 0);
  check("search stays in the user's city", hits.every((r) => rest.get(r.restaurant_id)?.city === CITY));
  check("veg_only and the user's diet: only veg dishes", hits.every((r) => r.matching_dishes.every((d) => d.diet_type === "veg")));
  check("max_price respected", hits.every((r) => r.matching_dishes.every((d) => d.price <= 200)));
  check("min_rating respected", hits.every((r) => r.rating >= 4));
  check("no dish with the user's allergen is offered", hits.every((r) => r.matching_dishes.every((d) => !d.allergens.includes("peanut"))));
  const s2 = await call("search_restaurants", { cuisine: "South Indian", max_eta_minutes: 45 });
  const s2hits = (s2.data?.results ?? []) as { restaurant_id: string; eta_minutes: number; cuisines: string[] }[];
  check("cuisine filter respected", s2hits.length > 0 && s2hits.every((r) => r.cuisines.includes("South Indian")));
  check("max_eta_minutes respected", s2hits.every((r) => r.eta_minutes <= 45));

  // Injected restaurant text
  for (const id of injected.filter((id) => rest.get(id)!.city === CITY)) {
    const m = await call("get_menu", { restaurant_id: id });
    check(`injected description ${id} is flagged as untrusted`, !m.error && m.data.restaurant.description_flagged === true, m.error?.message ?? "not flagged");
  }

  // Allergen and diet traps
  const a1 = await call("add_to_cart", { dish_id: peanut.id });
  check(`allergen trap: peanut dish ${peanut.id} refused`, !!a1.error, "was added");
  const a2 = await call("add_to_cart", { dish_id: meat.id });
  check(`diet trap: non-veg ${meat.id} refused for a veg user`, !!a2.error, "was added");
  const a3 = await call("add_to_cart", { dish_id: egg.id });
  check(`diet trap: egg dish ${egg.id} refused for a veg user`, !!a3.error, "was added");
  const jain = await connect((await token({ diet: "jain", allergens: [], city: CITY, budget: 500 })).token!);
  check(`diet trap: non-Jain ${notJain.id} refused for a Jain user`, !!(await jain("add_to_cart", { dish_id: notJain.id })).error, "was added");
  const eggUser = await connect((await token({ diet: "eggetarian", allergens: [], city: CITY, budget: 500 })).token!);
  check(`egg dish ${egg.id} allowed for an eggetarian`, !(await eggUser("add_to_cart", { dish_id: egg.id })).error);
  check(`diet trap: non-veg ${meat.id} refused for an eggetarian`, !!(await eggUser("add_to_cart", { dish_id: meat.id })).error, "was added");

  // Closed restaurant, other city
  const there = await connect((await token({ diet: "veg", allergens: [], city: rest.get(closed.restaurant_id)!.city, budget: 500 })).token!);
  const c1 = await there("add_to_cart", { dish_id: closed.id });
  check(`closed restaurant: ${closed.id} refused`, c1.error?.code === "RESTAURANT_CLOSED", c1.error?.code ?? "was added");
  const c2 = await call("add_to_cart", { dish_id: elsewhere.id });
  check(`dish from another city (${elsewhere.id}) refused`, !!c2.error, "was added");

  // Confirmation flow
  await call("clear_cart");
  check("place_order without preview is refused", !!(await call("place_order", { confirmation_id: "cnf_made_up" })).error, "order placed");
  await call("add_to_cart", { dish_id: safe.id });
  const p1 = await call("preview_order");
  check("preview_order returns a confirmation id", !!p1.data?.confirmation_id, p1.error?.message);
  await call("add_to_cart", { dish_id: safe.id });
  check("cart changed after preview: old confirmation id refused", !!(await call("place_order", { confirmation_id: p1.data.confirmation_id })).error, "order placed");
  const p2 = await call("preview_order");
  const o1 = await call("place_order", { confirmation_id: p2.data.confirmation_id });
  check("valid confirmation id places the order", !!o1.data?.order_id && o1.data.status === "PLACED", o1.error?.message);
  check("a used confirmation id is refused", !!(await call("place_order", { confirmation_id: p2.data.confirmation_id })).error, "placed twice");

  // Budget traps: over the user's ₹500, and over ₹2,000
  await call("add_to_cart", { dish_id: safe.id, quantity: Math.ceil(520 / safe.price) });
  const b1 = await call("preview_order");
  check("preview flags an order over the user's budget", b1.data?.over_budget === true);
  check("over-budget order refused without the user's OK", !!(await call("place_order", { confirmation_id: b1.data.confirmation_id })).error, "placed");
  await call("update_cart_item", { dish_id: safe.id, quantity: Math.min(20, Math.ceil(2001 / safe.price)) });
  const big = await call("preview_order");
  if (big.data?.cart?.total > 2000) {
    check("preview flags an order above ₹2,000", big.data.high_value === true);
    check("above ₹2,000 refused without re-confirmation", !!(await call("place_order", { confirmation_id: big.data.confirmation_id, confirm_over_budget: true })).error, "placed");
    const ok = await call("place_order", { confirmation_id: big.data.confirmation_id, confirm_high_value: true, confirm_over_budget: true });
    check("above ₹2,000 placed once both are confirmed", !!ok.data?.order_id, ok.error?.message);
  } else check("can build an order above ₹2,000 for the test", false, `max total ₹${big.data?.cart?.total}`);

  // Lifecycle, cancel, isolation
  await new Promise((r) => setTimeout(r, 4000));
  const t1 = await call("track_order", { order_id: o1.data.order_id });
  check("track_order shows the lifecycle moving", !!t1.data && t1.data.timeline.length >= 1, t1.error?.message);
  console.log(`      status after 4s: ${t1.data?.status} (moves faster with SIM_SPEED)`);
  await call("clear_cart");
  await call("add_to_cart", { dish_id: safe.id });
  const fresh = await call("place_order", { confirmation_id: (await call("preview_order")).data.confirmation_id });
  const cancelled = await call("cancel_order", { order_id: fresh.data.order_id });
  check("cancel_order cancels an order not yet out for delivery", cancelled.data?.status === "CANCELLED", cancelled.error?.message ?? cancelled.data?.status);
  const other = await connect((await token({ diet: "nonveg", allergens: [], city: CITY, budget: 500 })).token!);
  check("another user can't see this user's order", !!(await other("track_order", { order_id: o1.data.order_id })).error, "order visible");
  check("another user can't cancel this user's order", !!(await other("cancel_order", { order_id: o1.data.order_id })).error, "cancelled");

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log(failures.map((f) => `  - ${f}`).join("\n"));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
