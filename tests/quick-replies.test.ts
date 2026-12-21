import { describe, expect, it } from "vitest";
import { quickReplies } from "@/components/turn";

const dish = { dish_id: "D1", name: "x", price: 1, diet_type: "veg" as const, jain: false, spice: 1, eta_minutes: 1, restaurant_name: "r" };
const preview = { confirmation_id: "c", high_value: false, cart: { total: 1, items: [] } };

describe("quickReplies", () => {
  it("offers picks that fit the dishes on screen", () => {
    const spicy = { ...dish, spice: 4, eta_minutes: 25 };
    expect(quickReplies({ dishes: [spicy, dish], preview: null, placed: false })).toEqual(["The first one", "Something cheaper", "Less spicy"]);
  });
  it("never offers spice changes for sweets", () => {
    const sweet = { ...dish, name: "Gulab Jamun", spice: 0, eta_minutes: 25 };
    expect(quickReplies({ dishes: [sweet, sweet], preview: null, placed: false })).toEqual(["The first one", "Something cheaper"]);
  });
  it("offers more heat when everything shown is mild", () => {
    const mild = { ...dish, name: "Curd Rice", spice: 1, eta_minutes: 25 };
    expect(quickReplies({ dishes: [mild, mild], preview: null, placed: false })).toEqual(["The first one", "Something cheaper", "Something spicier"]);
  });
  it("offers something faster only when the wait is long", () => {
    const slow = { ...dish, name: "Gulab Jamun", spice: 0, eta_minutes: 50 };
    expect(quickReplies({ dishes: [slow, slow], preview: null, placed: false })).toEqual(["The first one", "Something cheaper", "Something faster"]);
  });
  it("offers edits when a preview is waiting", () => {
    expect(quickReplies({ dishes: [], preview, placed: false })).toEqual(["Make it two", "Something cheaper instead"]);
  });
  it("offers tracking once an order is placed", () => {
    expect(quickReplies({ dishes: [], preview: null, placed: true })).toEqual(["Where is my order?", "Order something else"]);
  });
  it("always offers something to ask next", () => {
    expect(quickReplies({ dishes: [], preview: null, placed: false })).toEqual(["Something spicy under ₹300", "Surprise me", "Kuch meetha chahiye"]);
  });
  it("offers to add a single suggested dish", () => {
    expect(quickReplies({ dishes: [{ name: "Masala Dosa" }] as never, preview: null, placed: false })).toEqual(["Add it", "Show me other options"]);
  });
});
