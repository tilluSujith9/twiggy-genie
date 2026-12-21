import { describe, expect, it } from "vitest";
import { quickReplies } from "@/components/turn";

const dish = { dish_id: "D1", name: "x", price: 1, diet_type: "veg" as const, jain: false, spice: 1, eta_minutes: 1, restaurant_name: "r" };
const preview = { confirmation_id: "c", high_value: false, cart: { total: 1, items: [] } };

describe("quickReplies", () => {
  it("offers picks when Genie listed dishes", () => {
    expect(quickReplies({ dishes: [dish, dish], preview: null, placed: false })).toEqual(["The first one", "Something cheaper", "Less spicy"]);
  });
  it("offers edits when a preview is waiting", () => {
    expect(quickReplies({ dishes: [], preview, placed: false })).toEqual(["Make it two", "Something cheaper instead"]);
  });
  it("offers tracking once an order is placed", () => {
    expect(quickReplies({ dishes: [], preview: null, placed: true })).toEqual(["Where is my order?", "Order something else"]);
  });
  it("offers nothing otherwise", () => {
    expect(quickReplies({ dishes: [], preview: null, placed: false })).toEqual([]);
  });
});
