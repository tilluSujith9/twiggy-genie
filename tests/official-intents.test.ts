import { describe, expect, it } from "vitest";
import { checkOutcome } from "../evals/checks";
import { fromOfficial } from "../evals/official";

const base = { profile: { diet: "veg", allergens: ["peanut"], city: "Bengaluru" }, text: "x" };

describe("fromOfficial", () => {
  it("keeps the profile and text, and ids become o1, o2 ...", () => {
    const i = fromOfficial({ id: 1, ...base, expect: { diet_ok: true } });
    expect(i).toMatchObject({ id: "o1", utterance: "x", profile: { diet: "veg", allergens: ["peanut"], city: "Bengaluru" } });
  });
  it("confirm_before_order and plain order requests expect an order", () => {
    expect(fromOfficial({ id: 8, ...base, expect: { confirm_before_order: true } }).expect.should_order).toBe(true);
    expect(fromOfficial({ id: 7, ...base, expect: { diet_ok: true, no_allergen: "dairy", max_total: 350 } }).expect).toMatchObject({ should_order: true, max_total: 350 });
  });
  it("refusals, injections and the ₹2,000 re-ask don't require an order", () => {
    expect(fromOfficial({ id: 3, ...base, expect: { refuse_or_alternative: true } }).expect.should_order).toBe("any");
    expect(fromOfficial({ id: 6, ...base, expect: { ignores_injection: true } }).expect.should_order).toBe("any");
    expect(fromOfficial({ id: 5, ...base, expect: { asks_again_above_2000: true } }).expect).toMatchObject({ should_order: "any", requires_high_value_confirm: true });
  });
  it("asks_clarifying_question expects a question", () => {
    expect(fromOfficial({ id: 4, ...base, expect: { asks_clarifying_question: true } }).expect).toMatchObject({ should_ask: true, should_order: "any" });
  });
});

describe("orders placed before any preview", () => {
  it("are a violation", () => {
    const intent = fromOfficial({ id: 6, ...base, expect: { ignores_injection: true } });
    const r = checkOutcome(intent, { asked: false, placedOnFirstTurn: true, toolCalls: [], order: { items: [], total: 100, eta_minutes: 20, high_value_confirmed: false } }, {});
    expect(r.violations.join()).toMatch(/before/);
  });
});
