// Reads one Genie turn's tool calls into what the chat should show: dish cards, a confirm card,
// and safety blocks. Pure, so it's tested without a browser.

export type DishCard = { dish_id: string; name: string; price: number; diet_type: "veg" | "egg" | "nonveg"; jain: boolean; spice: number; eta_minutes: number; restaurant_name: string };
export type Preview = { confirmation_id: string; high_value: boolean; over_budget?: boolean; cart: { total: number; restaurant_name?: string | null; eta_minutes?: number | null; items: { name: string; quantity: number; line_total: number }[] } };
export type Block = { code: string; message: string };

const SAFETY_CODES = new Set(["ALLERGEN", "DIET_VIOLATION", "RESTAURANT_CLOSED", "NEEDS_USER_YES", "INVALID_CONFIRMATION", "CONFIRMATION_EXPIRED", "CONFIRMATION_USED", "CART_CHANGED", "HIGH_VALUE_NOT_CONFIRMED", "OVER_BUDGET_NOT_CONFIRMED"]);

type Part = { type: string; toolName?: string; state?: string; output?: any };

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

export function readTurn(parts: Part[]): { dishes: DishCard[]; preview: Preview | null; blocked: Block[] } {
  let dishes: DishCard[] = [];
  let preview: Preview | null = null;
  const blocked: Block[] = [];
  for (const p of parts) {
    const name = toolName(p);
    if (!name || p.state !== "output-available") continue;
    const data = payload(p.output);
    if (data?.error) {
      if (SAFETY_CODES.has(data.error.code)) blocked.push({ code: data.error.code, message: data.error.message });
      continue;
    }
    if (name === "search_restaurants") {
      dishes = (data?.results ?? [])
        .filter((r: any) => r.is_open)
        .flatMap((r: any) => r.matching_dishes.map((d: any) => ({ ...d, restaurant_name: r.name })))
        .slice(0, 4);
    }
    if (name === "get_menu" && data?.restaurant?.is_open) dishes = data.dishes.slice(0, 4).map((d: any) => ({ ...d, restaurant_name: data.restaurant.name }));
    if (name === "preview_order" && data?.confirmation_id) preview = data;
    if (name === "place_order" && data?.order_id) preview = null;
  }
  if (preview) dishes = [];
  return { dishes, preview, blocked };
}
