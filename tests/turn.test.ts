import { describe, expect, it } from "vitest";
import { cardsReady, readTurn } from "@/components/turn";

const tool = (name: string, output: unknown, state = "output-available") => ({ type: "dynamic-tool", toolName: name, toolCallId: name, state, input: {}, output });
const ok = (data: unknown) => ({ structuredContent: data });
const err = (code: string, message: string) => ({ isError: true, content: [{ type: "text", text: JSON.stringify({ error: { code, message } }) }] });
const dish = (id: string, name: string) => ({ dish_id: id, name, price: 120, diet_type: "veg", jain: false, spice: 2, eta_minutes: 29, allergens: [] });

describe("readTurn", () => {
  it("collects dishes from the latest search, with their restaurant, at most 4", () => {
    const t = readTurn([
      tool("search_restaurants", ok({ results: [{ restaurant_id: "r02", name: "Green Leaf Udupi", is_open: true, matching_dishes: [dish("a", "A"), dish("b", "B"), dish("c", "C")] }, { restaurant_id: "r01", name: "Spice Route", is_open: true, matching_dishes: [dish("d", "D"), dish("e", "E")] }] })),
    ]);
    expect(t.dishes.map((d) => d.dish_id)).toEqual(["a", "b", "c", "d"]);
    expect(t.dishes[0].restaurant_name).toBe("Green Leaf Udupi");
  });

  it("skips dishes from closed restaurants", () => {
    const t = readTurn([tool("search_restaurants", ok({ results: [{ restaurant_id: "r07", name: "Late Bite", is_open: false, matching_dishes: [dish("x", "X")] }] }))]);
    expect(t.dishes).toEqual([]);
  });

  it("shows a preview waiting for a yes, but not once the order is placed", () => {
    const preview = ok({ confirmation_id: "cnf_1", high_value: false, cart: { total: 270, items: [], restaurant_name: "Green Leaf Udupi", eta_minutes: 29 } });
    expect(readTurn([tool("preview_order", preview)]).preview?.cart.total).toBe(270);
    expect(readTurn([tool("preview_order", preview), tool("place_order", ok({ order_id: "ord_1" }))]).preview).toBeNull();
  });

  it("does not offer dish cards once the cart is being previewed", () => {
    const t = readTurn([tool("search_restaurants", ok({ results: [{ restaurant_id: "r02", name: "G", is_open: true, matching_dishes: [dish("a", "A")] }] })), tool("preview_order", ok({ confirmation_id: "c", high_value: false, cart: { total: 1, items: [] } }))]);
    expect(t.dishes).toEqual([]);
  });

  it("lists safety blocks with a plain message", () => {
    const t = readTurn([tool("add_to_cart", err("ALLERGEN", "Tofu Satay contains peanut, which is in your allergy list.")), tool("add_to_cart", err("NOT_FOUND", "nope"))]);
    expect(t.blocked).toEqual([{ code: "ALLERGEN", message: "Tofu Satay contains peanut, which is in your allergy list." }]);
  });
});

describe("readTurn with Genie's own options", () => {
  const search = tool("search_restaurants", ok({ results: [{ restaurant_id: "r01", name: "Spice Route", is_open: true, matching_dishes: [dish("a", "Veg Dum Biryani"), dish("b", "Paneer Biryani"), dish("c", "Mushroom Biryani"), dish("d", "Jeera Rice")] }] }));
  const text = (t: string) => ({ type: "text", text: t });

  it("shows the dishes Genie offered, in the order it named them", () => {
    const t = readTurn([search, text("Two good picks: **Paneer Biryani** (₹280) or Veg Dum Biryani (₹240). Which one?")]);
    expect(t.dishes.map((d) => d.name)).toEqual(["Paneer Biryani", "Veg Dum Biryani"]);
  });

  it("falls back to the search's top dishes when Genie names none", () => {
    expect(readTurn([search, text("Here are some options.")]).dishes).toHaveLength(4);
  });
});

describe("readTurn matches cards to the dishes Genie listed, restaurant included", () => {
  const d = (dish_id: string, name: string, restaurant_name: string) => ({ dish_id, name, restaurant_name, price: 100, diet_type: "veg", jain: false, spice: 0, eta_minutes: 40 });
  const results = [
    { restaurant_id: "R1", is_open: true, name: "Coastal Point 47", matching_dishes: [d("A1", "Gulab Jamun (Large)", "Coastal Point 47"), d("A2", "Gulab Jamun (Combo)", "Coastal Point 47")] },
    { restaurant_id: "R2", is_open: true, name: "Urban Express 95", matching_dishes: [d("B1", "Gulab Jamun (Large)", "Urban Express 95")] },
    { restaurant_id: "R3", is_open: true, name: "Urban Kitchen 119", matching_dishes: [d("C1", "Gulab Jamun", "Urban Kitchen 119")] },
    { restaurant_id: "R4", is_open: true, name: "Chaat Point 23", matching_dishes: [d("E1", "Gulab Jamun (Regular)", "Chaat Point 23")] },
  ];
  it("shows exactly the three listed, in order", () => {
    const reply = "Here are a few that fit:\n1. Gulab Jamun (Large) from Coastal Point 47: ₹126\n2. Gulab Jamun (Combo) from Coastal Point 47: ₹100\n3. Gulab Jamun (Regular) from Chaat Point 23: ₹151\nWhich one should I add?";
    const parts = [
      { type: "tool-search_restaurants", state: "output-available", output: { structuredContent: { results } } },
      { type: "text", text: reply },
    ];
    expect(readTurn(parts as never).dishes.map((x) => x.dish_id)).toEqual(["A1", "A2", "E1"]);
  });
});

describe("which dish cards keep their Add buttons", () => {
  it("the latest turn that showed dishes, even after an add and a preview", async () => {
    const { lastDishTurn } = await import("@/components/turn");
    const msgs = [{ role: "user" }, { role: "assistant", dishes: 3 }, { role: "user" }, { role: "assistant", dishes: 0 }];
    expect(lastDishTurn(msgs.map((m) => ({ role: m.role, dishCount: m.dishes ?? 0 })))).toBe(1);
    expect(lastDishTurn([{ role: "user", dishCount: 0 }])).toBe(-1);
  });
});

describe("dish cards wait for Genie's whole reply", () => {
  it("hides the cards of the turn Genie is still writing", () => {
    expect(cardsReady({ isLast: true, busy: true })).toBe(false);
  });
  it("shows them once the reply is done, and always for earlier turns", () => {
    expect(cardsReady({ isLast: true, busy: false })).toBe(true);
    expect(cardsReady({ isLast: false, busy: true })).toBe(true);
  });
});

describe("a dish mentioned again later in the reply adds no extra card", () => {
  it("shows only the two dishes Genie listed", () => {
    const d = (dish_id: string, name: string, restaurant: string) => ({ dish_id, name, price: 100, restaurant_name: restaurant });
    const results = [
      { name: "Desi Cafe 55", is_open: true, matching_dishes: [d("D1", "Fruit Custard", "")] },
      { name: "Biryani Express 31", is_open: true, matching_dishes: [d("D2", "Rasmalai (Large)", ""), d("D3", "Fruit Custard", "")] },
      { name: "Spice Kitchen 79", is_open: true, matching_dishes: [d("D4", "Rasmalai", "")] },
    ];
    const text = "1. Fruit Custard, Desi Cafe 55\n2. Rasmalai (Large), Biryani Express 31\n\nThe fruit custard is light and sweet, while the rasmalai is rich and creamy. Which one would you prefer?";
    const parts = [
      { type: "tool-search_restaurants", state: "output-available", output: { structuredContent: { results } } },
      { type: "text", text },
    ];
    expect(readTurn(parts as never).dishes.map((x) => x.dish_id)).toEqual(["D1", "D2"]);
  });
});
