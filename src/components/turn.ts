import { onePerName } from "@/domain/dedupe";
// Reads one Genie turn's tool calls into what the chat should show: dish cards, a confirm card,
// and safety blocks. Pure, so it's tested without a browser.

export type DishCard = { dish_id: string; name: string; price: number; diet_type: "veg" | "egg" | "nonveg"; jain: boolean; spice: number; eta_minutes: number; restaurant_name: string };
export type Preview = { confirmation_id: string; high_value: boolean; over_budget?: boolean; cart: { total: number; restaurant_name?: string | null; eta_minutes?: number | null; items: { name: string; quantity: number; line_total: number }[] } };
export type Block = { code: string; message: string };
/** A restaurant offered as a card: what it cooks, and the dishes worth trying there. */
export type PlaceCard = { restaurant_id: string; name: string; cuisines: string[]; rating: number; eta_minutes: number; picks: DishCard[] };

/** "different restaurant", "other places", "somewhere else": the user wants restaurants, not dishes.
 * Typos allowed ("restaraunt"); "place the order" / "place it" is not a place. */
export function asksForPlaces(text: string): boolean {
  const t = text.toLowerCase();
  if (/\b(rest\w*r\w*nts?|restros?|restos?|hotels?|dhabas?|cafes?|outlets?|somewhere|elsewhere|kahin aur)\b/.test(t)) return true;
  if (/(रेस्टोरेंट|रेस्तरां|होटल|ढाबा|दूसरी जगह|कहीं और)/.test(t)) return true;
  return /\bplaces?\b/.test(t) && !/\bplace\s+(the\s+|my\s+)?(order|it)\b/.test(t);
}

const SAFETY_CODES = new Set(["ALLERGEN", "DIET_VIOLATION", "RESTAURANT_CLOSED", "NEEDS_USER_YES", "INVALID_CONFIRMATION", "CONFIRMATION_EXPIRED", "CONFIRMATION_USED", "CART_CHANGED", "HIGH_VALUE_NOT_CONFIRMED", "OVER_BUDGET_NOT_CONFIRMED"]);

type Part = { type: string; toolName?: string; state?: string; output?: any; text?: string };

export function toolName(p: Part): string | null {
  if (p.type === "dynamic-tool") return p.toolName ?? null;
  return p.type.startsWith("tool-") ? p.type.slice(5) : null;
}

/** A tool result's payload: structuredContent on success, the JSON error in the text on failure. */
export function payload(out: any): any {
  if (out?.structuredContent) return out.structuredContent;
  try {
    return JSON.parse(out?.content?.[0]?.text);
  } catch {
    return out;
  }
}

export function readTurn(parts: Part[], userText = ""): { dishes: DishCard[]; places: PlaceCard[]; preview: Preview | null; blocked: Block[] } {
  let dishes: DishCard[] = [];
  let found: any[] = [];
  let preview: Preview | null = null;
  const blocked: Block[] = [];
  let said = "";
  for (const p of parts) {
    if (p.type === "text") said += " " + (p.text ?? "");
    const name = toolName(p);
    if (!name || p.state !== "output-available") continue;
    const data = payload(p.output);
    if (data?.error) {
      if (SAFETY_CODES.has(data.error.code)) blocked.push({ code: data.error.code, message: data.error.message });
      continue;
    }
    if (name === "search_restaurants") {
      found = (data?.results ?? []).filter((r: any) => r.is_open);
      dishes = (data?.results ?? [])
        .filter((r: any) => r.is_open)
        .flatMap((r: any) => r.matching_dishes.map((d: any) => ({ ...d, restaurant_name: r.name })));
    }
    if (name === "get_menu" && data?.restaurant?.is_open) dishes = data.dishes.map((d: any) => ({ ...d, restaurant_name: data.restaurant.name }));
    if (name === "preview_order" && data?.confirmation_id) preview = data;
    if (name === "place_order" && data?.order_id) preview = null;
  }
  if (preview) dishes = [];
  dishes = onePerName(dishes, (d) => d.restaurant_name);
  // Asked for restaurants: cards for the restaurants Genie named (else the top ones), each with its best dishes.
  if (!preview && found.length && asksForPlaces(userText)) {
    const low = said.toLowerCase();
    const named = found.filter((r) => low.includes(String(r.name).toLowerCase())).sort((a, b) => low.indexOf(a.name.toLowerCase()) - low.indexOf(b.name.toLowerCase()));
    const places: PlaceCard[] = (named.length ? named : found).slice(0, 4).map((r) => ({
      restaurant_id: r.restaurant_id,
      name: r.name,
      cuisines: r.cuisines ?? [],
      rating: r.rating,
      eta_minutes: r.eta_minutes,
      // The dish they asked about first, then what the place is known for.
      picks: [...onePerName([...(r.matching_dishes ?? [])].sort((a: any, b: any) => (b.rating ?? 0) - (a.rating ?? 0))).slice(0, r.known_for?.length ? 1 : 2), ...(r.known_for ?? [])]
        .slice(0, 2)
        .map((d: any) => ({ ...d, restaurant_name: r.name })),
    }));
    return { dishes: [], places, preview, blocked };
  }
  dishes = offered(dishes, said);
  return { dishes, places: [], preview, blocked };
}

/**
 * The dishes Genie named in its reply, in the order it named them; otherwise the top results.
 * Read line by line: on each line the most specific dish name wins ("Gulab Jamun (Large)" over
 * "Gulab Jamun"), and the restaurant named on that line decides between dishes that share a name.
 */
function offered(dishes: DishCard[], said: string): DishCard[] {
  const picked: DishCard[] = [];
  const seen = new Set<string>();
  for (const line of said.toLowerCase().split(/\n|(?<=[.!?])\s+/)) {
    // Several dishes can sit on one line; take them left to right.
    const hits = dishes
      .map((d) => ({ d, at: line.indexOf(d.name.toLowerCase()) }))
      .filter((x) => x.at >= 0);
    // Drop a hit that is only part of a longer name found at the same place.
    const specific = hits.filter((x) => !hits.some((y) => y.at === x.at && y.d.name.length > x.d.name.length));
    const byName = new Map<string, DishCard[]>();
    for (const x of specific.sort((p, q) => p.at - q.at)) byName.set(x.d.name.toLowerCase(), [...(byName.get(x.d.name.toLowerCase()) ?? []), x.d]);
    for (const [name, same] of byName) {
      const named = same.find((d) => line.includes(d.restaurant_name.toLowerCase()));
      // A later mention without a restaurant ("the rasmalai is rich") refers back to a dish already
      // listed, possibly by a shorter name ("Rasmalai" for "Rasmalai (Large)"): no extra card.
      if (!named && picked.some((p) => p.name.toLowerCase().startsWith(name))) continue;
      const here = named ?? same[0];
      if (!seen.has(here.dish_id)) {
        seen.add(here.dish_id);
        picked.push(here);
      }
    }
  }
  return (picked.length ? picked : dishes).slice(0, 4);
}

/** One-tap replies above the input, fitted to where the conversation is. */
export function quickReplies(state: { dishes: DishCard[]; preview: Preview | null; placed: boolean }): string[] {
  if (state.placed) return ["Where is my order?", "Order something else"];
  if (state.preview) return ["Make it two", "Something cheaper instead"];
  if (state.dishes.length > 1) {
    // Only suggestions that make sense for what's on screen: no spice talk for sweets.
    const hottest = Math.max(...state.dishes.map((d) => d.spice ?? 0));
    const out = ["The first one", "Something cheaper"];
    if (hottest >= 3) out.push("Less spicy");
    else if (hottest > 0) out.push("Something spicier");
    if (Math.max(...state.dishes.map((d) => d.eta_minutes ?? 0)) > 40) out.push("Something faster");
    return out;
  }
  if (state.dishes.length === 1) return ["Add it", "Show me other options"];
  return ["Something spicy under ₹300", "Surprise me", "Kuch meetha chahiye"];
}

/**
 * What the bill's button does. "place" only when Genie's latest preview is for exactly this bill
 * (same total, same dishes and quantities); pressing it sends the user's yes, which the server still checks.
 */
export type BillAction = { kind: "place"; total: number; preview: Preview; confirmAmount: boolean } | { kind: "review" } | null;

export function billAction(
  cart: { total: number; items: { name: string; quantity: number }[] },
  previews: Preview | null | (Preview | null)[],
): BillAction {
  if (!cart.items.length) return null;
  const key = (items: { name: string; quantity: number }[]) => items.map((i) => `${i.name}×${i.quantity}`).sort().join("|");
  for (const p of Array.isArray(previews) ? previews : [previews]) {
    if (p && p.cart.total === cart.total && key(p.cart.items) === key(cart.items)) {
      return { kind: "place", total: cart.total, preview: p, confirmAmount: !!(p.high_value || p.over_budget) };
    }
  }
  return { kind: "review" };
}

/** Starter suggestions for the meal it is now in India (the dataset's cities are all in IST). */
export function ideasFor(now: Date = new Date()): string[] {
  const h = (now.getUTCHours() + now.getUTCMinutes() / 60 + 5.5) % 24;
  const meal =
    h >= 5 && h < 11 ? "Idli or dosa for breakfast"
    : h >= 11 && h < 16 ? "A filling thali for lunch"
    : h >= 16 && h < 19 ? "An evening snack under ₹200"
    : h >= 19 && h < 23 ? "Biryani for dinner"
    : "Something light, it's late";
  return [meal, "Something spicy under ₹300", "Surprise me", "Kuch meetha chahiye"];
}

/** The latest Genie turn that showed dish cards: its Add buttons stay live, so a second dish can be added after the first. */
export function lastDishTurn(turns: { role: string; dishCount: number }[]): number {
  for (let i = turns.length - 1; i >= 0; i--) if (turns[i].role === "assistant" && turns[i].dishCount > 0) return i;
  return -1;
}

export type CardState = { kind: "add" } | { kind: "adding" } | { kind: "qty"; quantity: number };

/** A dish card's button: its quantity once it's on the bill, "Adding" while Genie adds it, else Add. */
export function cardState(dishId: string, cart: { items: { dish_id: string; quantity: number }[] } | null, pending: string | null): CardState {
  const line = cart?.items.find((i) => i.dish_id === dishId);
  if (line && line.quantity > 0) return { kind: "qty", quantity: line.quantity };
  if (pending === dishId) return { kind: "adding" };
  return { kind: "add" };
}

/** Cards wait until Genie has finished writing: mid-reply they'd show search results, then swap to the dishes it names. */
export function cardsReady({ isLast, busy }: { isLast: boolean; busy: boolean }): boolean {
  return !(isLast && busy);
}

/** One line on what Genie is doing while it works ("Looking for pav bhaji near you…"); null once it writes. */
export function liveLabel(parts: Part[]): string | null {
  if (parts.some((p) => p.type === "text" && p.text?.trim())) return null;
  const open = [...parts].reverse().find((p) => (p.type === "dynamic-tool" || p.type.startsWith("tool-")) && p.state !== "output-available" && p.state !== "output-error");
  if (!open) return null;
  const name = open.toolName ?? open.type.replace(/^tool-/, "");
  const query = (open as { input?: { query?: string } }).input?.query?.trim();
  switch (name) {
    case "search_restaurants": return query ? `Looking for ${query} near you…` : "Looking at what's open near you…";
    case "get_menu": return "Reading the menu…";
    case "add_to_cart": case "update_cart_item": return "Adding it to your bill…";
    case "clear_cart": return "Clearing your bill…";
    case "preview_order": return "Checking your total…";
    case "place_order": return "Placing your order…";
    case "track_order": return "Checking on your order…";
    case "cancel_order": return "Cancelling your order…";
    default: return "Working on it…";
  }
}

/** What to show on the start screen at this hour (IST): a title and the search behind it. */
export function mealtime(hour: number): { title: string; query: string } {
  if (hour >= 6 && hour < 11) return { title: "Breakfast picks", query: "dosa" };
  if (hour >= 11 && hour < 16) return { title: "Lunch picks", query: "thali" };
  if (hour >= 16 && hour < 19) return { title: "Evening snacks", query: "chaat" };
  if (hour >= 19 && hour < 23) return { title: "Dinner picks", query: "biryani" };
  return { title: "Late-night picks", query: "noodles" };
}

const STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const STAGE_LABEL: Record<string, string> = { PLACED: "Order placed", ACCEPTED: "Restaurant accepted", PREPARING: "Being cooked", OUT_FOR_DELIVERY: "On the way", DELIVERED: "Delivered", CANCELLED: "Cancelled" };
export const STAGE_STEPS = ["Placed", "Accepted", "Cooking", "On the way", "Delivered"];

/** Where an order is, for the tracking card: the step index (-1 when cancelled) and whether it's still moving. */
export function orderStage(status: string): { step: number; label: string; live: boolean } {
  const step = STAGES.indexOf(status);
  return { step, label: STAGE_LABEL[status] ?? status, live: step >= 0 && step < 4 };
}

/** One of each dish, whatever its size or variant: "Pav Bhaji (Large)" and "Pav Bhaji (Special)" are one dish. */
export function distinctDishes<T extends { name: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((d) => {
    const base = d.name.replace(/\s*\(.*?\)\s*/g, " ").trim().toLowerCase();
    return !seen.has(base) && !!seen.add(base);
  });
}
