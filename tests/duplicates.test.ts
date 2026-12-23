import { describe, expect, it } from "vitest";
import { onePerName } from "@/domain/catalog";
import { readTurn } from "@/components/turn";

// The dataset lists some dishes twice in one restaurant (same name, diet and allergens; another price).
const vada = (dish_id: string, price: number, restaurant_name = "Chaat Hub 1") => ({ dish_id, name: "Medu Vada", price, restaurant_name });

describe("a dish listed twice in one restaurant shows once", () => {
  it("keeps the cheaper copy, in the original order", () => {
    const out = onePerName([{ dish_id: "D1", name: "Idli", price: 90 }, vada("D6", 343), vada("D7", 286)]);
    expect(out.map((d) => d.dish_id)).toEqual(["D1", "D7"]);
  });
  it("keeps the same dish from two different restaurants", () => {
    expect(onePerName([vada("D6", 343), vada("D9", 300, "Sweet Corner 85")], (d) => d.restaurant_name).length).toBe(2);
  });
  it("dish cards from a menu don't repeat a name", () => {
    const parts = [{ type: "tool-get_menu", state: "output-available", output: { structuredContent: { restaurant: { name: "Chaat Hub 1", is_open: true }, dishes: [vada("D6", 343), vada("D7", 286), { dish_id: "D1", name: "Idli", price: 90 }] } } }];
    expect(readTurn(parts as never).dishes.map((d) => d.dish_id)).toEqual(["D7", "D1"]);
  });
});
