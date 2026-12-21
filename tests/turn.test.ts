import { describe, expect, it } from "vitest";
import { readTurn } from "@/components/turn";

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
