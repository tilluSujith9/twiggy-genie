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
    expect(billAction(cart, preview)).toMatchObject({ kind: "place", total: 316 });
  });
  it("goes back to review once the bill changed after the preview", () => {
    expect(billAction({ total: 602, items: [{ name: "Masala Dosa (Combo)", quantity: 2 }] }, preview)).toEqual({ kind: "review" });
    expect(billAction({ total: 316, items: [{ name: "Plain Dosa", quantity: 1 }] }, preview)).toEqual({ kind: "review" });
  });
});

describe("billAction picks the preview that matches the bill and says when the amount needs confirming", () => {
  const cart = { total: 316, items: [{ name: "Masala Dosa (Combo)", quantity: 1 }] };
  const base = { confirmation_id: "cnf_a", high_value: false, cart: { total: 316, items: [{ name: "Masala Dosa (Combo)", quantity: 1, line_total: 286 }] } };
  it("carries the preview it matched, so the button places exactly that one", () => {
    expect(billAction(cart, [null, base])).toEqual({ kind: "place", total: 316, preview: base, confirmAmount: false });
  });
  it("asks to confirm the amount when it is high or over budget", () => {
    expect(billAction(cart, [{ ...base, over_budget: true }])).toMatchObject({ kind: "place", confirmAmount: true });
    expect(billAction(cart, [{ ...base, high_value: true }])).toMatchObject({ kind: "place", confirmAmount: true });
  });
  it("skips a stale preview and uses one that matches", () => {
    const stale = { ...base, confirmation_id: "cnf_old", cart: { ...base.cart, total: 999 } };
    expect(billAction(cart, [stale, base])).toMatchObject({ kind: "place", preview: { confirmation_id: "cnf_a" } });
  });
});
