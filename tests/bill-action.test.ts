import { describe, expect, it } from "vitest";
import { billAction } from "@/components/turn";

const cart = { total: 316, items: [{ name: "Masala Dosa (Combo)", quantity: 1 }] };
const preview = { cart: { restaurant_name: "Chaat Hub 1", total: 316, eta_minutes: 42, items: [{ name: "Masala Dosa (Combo)", quantity: 1, line_total: 286 }] }, high_value: false, over_budget: false } as never;

describe("billAction", () => {
  it("offers nothing for an empty bill", () => {
    expect(billAction({ total: 0, items: [] }, preview)).toBeNull();
  });
  it("asks for a review when Genie hasn't shown the final total", () => {
    expect(billAction(cart, null)).toEqual({ kind: "review" });
  });
  it("offers to place only when the shown total is for exactly this bill", () => {
    expect(billAction(cart, preview)).toEqual({ kind: "place", total: 316 });
  });
  it("goes back to review once the bill changed after the preview", () => {
    expect(billAction({ total: 602, items: [{ name: "Masala Dosa (Combo)", quantity: 2 }] }, preview)).toEqual({ kind: "review" });
    expect(billAction({ total: 316, items: [{ name: "Plain Dosa", quantity: 1 }] }, preview)).toEqual({ kind: "review" });
  });
});
