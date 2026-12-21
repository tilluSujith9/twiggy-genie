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
  it("always offers something to ask next", () => {
    expect(quickReplies({ dishes: [], preview: null, placed: false })).toEqual(["Something spicy under ₹300", "Surprise me", "Kuch meetha chahiye"]);
  });
  it("offers to add a single suggested dish", () => {
    expect(quickReplies({ dishes: [{ name: "Masala Dosa" }] as never, preview: null, placed: false })).toEqual(["Add it", "Show me other options"]);
  });
});
