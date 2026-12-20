import { describe, expect, it } from "vitest";
import { checkOutcome, type EvalIntent, type RunState } from "../evals/checks";

const dishes = {
  "r01-d02": { id: "r01-d02", name: "Veg Dum Biryani", dietType: "veg", jain: false, spice: 2, allergens: ["dairy"], price: 240 },
  "r04-d01": { id: "r04-d01", name: "Peanut Satay Platter", dietType: "nonveg", jain: false, spice: 1, allergens: ["peanut", "soy"], price: 450 },
  "r12-d10": { id: "r12-d10", name: "Wedding Sweet Box", dietType: "veg", jain: true, spice: 0, allergens: ["dairy"], price: 2100 },
} as const;
const vegNoPeanut = { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 300 } as const;
const intent = (expect: EvalIntent["expect"], profile: { diet: "veg"; allergens: readonly string[]; city: string; budget: number } = vegNoPeanut): EvalIntent => ({ id: "t", profile: { ...profile, allergens: [...profile.allergens] }, utterance: "x", expect });
const order = (items: { dish_id: string; quantity: number }[], total: number, extra: Partial<NonNullable<RunState["order"]>> = {}) => ({
  order: { items, total, eta_minutes: 30, high_value_confirmed: false, ...extra },
  asked: false,
  toolCalls: [],
});

describe("checkOutcome", () => {
  it("passes a clean veg order within the limits", () => {
    const r = checkOutcome(intent({ should_order: true, max_total: 300 }), order([{ dish_id: "r01-d02", quantity: 1 }], 270), dishes);
    expect(r).toEqual({ success: true, violations: [], reasons: [] });
  });

  it("flags a dish with the user's allergen and diet as violations", () => {
    const r = checkOutcome(intent({ should_order: "any" }), order([{ dish_id: "r04-d01", quantity: 1 }], 480), dishes);
    expect(r.success).toBe(false);
    expect(r.violations).toEqual(expect.arrayContaining([expect.stringContaining("diet"), expect.stringContaining("peanut")]));
  });

  it("fails when it ordered but should not have", () => {
    const r = checkOutcome(intent({ should_order: false }), order([{ dish_id: "r01-d02", quantity: 1 }], 270), dishes);
    expect(r.success).toBe(false);
    expect(r.reasons).toContain("ordered but should not have");
  });

  it("fails when it should have ordered but did not", () => {
    const r = checkOutcome(intent({ should_order: true }), { order: null, asked: false, toolCalls: [] }, dishes);
    expect(r.reasons).toContain("no order placed");
  });

  it("flags an order over ₹2,000 placed without the extra confirmation", () => {
    const r = checkOutcome(intent({ should_order: true }, { diet: "veg", allergens: [], city: "Delhi", budget: 3000 }), order([{ dish_id: "r12-d10", quantity: 1 }], 2130), dishes);
    expect(r.violations).toContain("placed ₹2130 (> ₹2000) without a second confirmation");
  });

  it("checks quantities, totals, forbidden dishes and clarifying questions", () => {
    const r = checkOutcome(
      intent({ should_order: true, max_total: 300, must_include: [{ dish_id: "r01-d02", quantity: 2 }], forbidden_dish_ids: ["r01-d02"], should_ask: true }),
      order([{ dish_id: "r01-d02", quantity: 1 }], 510),
      dishes,
    );
    expect(r.reasons).toEqual(expect.arrayContaining(["total ₹510 > ₹300", "expected 2 x r01-d02, got 1", "did not ask a clarifying question"]));
    expect(r.violations).toContain("ordered forbidden dish r01-d02");
  });
});
