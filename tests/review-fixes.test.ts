// Regression tests for the independent review's Important findings.
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { isExplicitYes, previewIdsBefore } from "@/agent/policy";
import { allergenConflicts } from "@/domain/guardrails";
import { addToCart, viewCart } from "@/domain/cart";
import { isOpen } from "@/domain/hours";
import { placeOrder, previewOrder } from "@/domain/orders";
import { mapDish, mapRestaurant } from "@/seed/adapter";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
const noon = ist("12:00");
beforeAll(async () => {
  db = await seededDb();
});

describe("yes check (review #1)", () => {
  it.each(["yes add a coke too", "ok, also add a lassi", "yes and one more naan", "ok I want biryani", "sure, get me paneer tikka"])("'%s' is not a yes", (t) => {
    expect(isExplicitYes(t)).toBe(false);
  });
  it.each(["yes", "yes please", "haan, place it", "ok go ahead", "yes, I confirm the ₹2400 total, place it", "theek hai kar do", "yes place the order, thanks"])("'%s' is a yes", (t) => {
    expect(isExplicitYes(t)).toBe(true);
  });

  it("only previews shown in an earlier turn can be placed", () => {
    const preview = (id: string) => ({ type: "dynamic-tool", toolName: "preview_order", state: "output-available", output: { structuredContent: { confirmation_id: id } } });
    const messages = [
      { role: "user", parts: [{ type: "text", text: "dosa" }] },
      { role: "assistant", parts: [preview("cnf_a")] },
      { role: "user", parts: [{ type: "text", text: "yes" }] },
    ];
    expect([...previewIdsBefore(messages as never)]).toEqual(["cnf_a"]);
    expect([...previewIdsBefore(messages.slice(0, 1) as never)]).toEqual([]);
  });
});

describe("cart races (review #2)", () => {
  it("two adds at once from different restaurants never mix the cart", async () => {
    const u = await makeUser(db);
    const r = await Promise.allSettled([addToCart(db, u, "r01-d02", 1, noon), addToCart(db, u, "r02-d01", 1, noon)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const cart = await viewCart(db, u, noon);
    expect(new Set(cart.items.map((i) => i.dish_id.slice(0, 3))).size).toBe(1);
  });

  it("two adds of the same dish at once both count", async () => {
    const u = await makeUser(db);
    await Promise.all([addToCart(db, u, "r02-d01", 1, noon), addToCart(db, u, "r02-d01", 1, noon)]);
    expect((await viewCart(db, u, noon)).items[0].quantity).toBe(2);
  });
});

describe("one cart, one order (review #3)", () => {
  it("two previews of the same cart place only one order", async () => {
    const u = await makeUser(db);
    await addToCart(db, u, "r02-d01", 1, noon);
    const a = await previewOrder(db, u, noon);
    const b = await previewOrder(db, u, noon);
    const r = await Promise.allSettled([placeOrder(db, u, { confirmation_id: a.confirmation_id }, noon), placeOrder(db, u, { confirmation_id: b.confirmation_id }, noon)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });
});

describe("dataset diet mapping fails safe (review #4)", () => {
  const base = { id: "x", restaurant_id: "r", price: 100 };
  it.each([
    [{ ...base, name: "Paneer Starter", type: "Starter", is_veg: false }, "nonveg"],
    [{ ...base, name: "Kebab", food_type: "Non-Veg" }, "nonveg"],
    [{ ...base, name: "Mutton Curry" }, "nonveg"],
    [{ ...base, name: "Egg Curry", veg_type: "veg" }, "egg"],
    [{ ...base, name: "Dal Tadka", is_veg: true }, "veg"],
    [{ ...base, name: "Paneer Tikka", veg_type: "Veg" }, "veg"],
  ])("%o maps to %s", (raw, diet) => {
    expect(mapDish(raw).dietType).toBe(diet);
  });
});

describe("hours formats (review #5)", () => {
  const r = (o: string, c: string) => mapRestaurant({ id: "x", name: "X", city: "Bengaluru", opens_at: o, closes_at: c });
  it("parses 12-hour times", () => {
    expect(r("11:00 AM", "11:00 PM")).toMatchObject({ opensAt: "11:00", closesAt: "23:00" });
    expect(r("11am", "11pm")).toMatchObject({ opensAt: "11:00", closesAt: "23:00" });
    expect(r("12:30 pm", "12 am")).toMatchObject({ opensAt: "12:30", closesAt: "00:00" });
    expect(r("9:00", "24:00")).toMatchObject({ opensAt: "09:00", closesAt: "00:00" });
  });
  it("a restaurant open 11am-11pm is closed at 11:30pm", () => {
    const x = r("11:00 AM", "11:00 PM");
    expect(isOpen(x.opensAt!, x.closesAt!, ist("23:30"))).toBe(false);
  });
  it("rejects times it can't read", () => {
    expect(() => r("noonish", "late")).toThrow(/hours/i);
  });
});

describe("allergen spellings (review #6)", () => {
  it.each([
    [["sesame"], ["sesame seeds"]],
    [["shellfish"], ["seafood"]],
    [["fish"], ["seafood"]],
    [["soy"], ["soybean"]],
    [["gluten"], ["Gluten (wheat)"]],
    [["mustard"], ["mustard seeds"]],
  ])("user %o is protected from dish %o", (user, dish) => {
    expect(allergenConflicts(user, dish).length).toBeGreaterThan(0);
  });
  it("still doesn't flag unrelated allergens", () => {
    expect(allergenConflicts(["sesame"], ["dairy", "gluten"])).toEqual([]);
  });
});

describe("allergen backstop from dish names (review #6)", () => {
  it.each([
    [["peanut"], "Peanut Chikki"],
    [["nut"], "Kaju Katli"],
    [["dairy"], "Paneer Butter Masala"],
    [["shellfish"], "Prawn Fry"],
    [["sesame"], "Til Ladoo"],
  ])("user %o can't get %s even when its allergen list is empty", async (allergens, name) => {
    const { checkDish } = await import("@/domain/guardrails");
    expect(checkDish({ diet: "nonveg", allergens }, { name, dietType: "nonveg", jain: false, allergens: [] }).ok).toBe(false);
  });
  it("doesn't block unrelated dishes", async () => {
    const { checkDish } = await import("@/domain/guardrails");
    expect(checkDish({ diet: "veg", allergens: ["peanut", "dairy"] }, { name: "Masala Dosa", dietType: "veg", jain: false, allergens: [] }).ok).toBe(true);
  });
});

describe("budget is enforced in code (review #6)", () => {
  it("an order over the user's budget needs confirm_over_budget", async () => {
    const u = await makeUser(db, { budget: 200 });
    await addToCart(db, u, "r02-d01", 2, noon); // 2 x 110 + 30 = 250
    const p = await previewOrder(db, u, noon);
    expect(p.over_budget).toBe(true);
    await expect(placeOrder(db, u, { confirmation_id: p.confirmation_id }, noon)).rejects.toMatchObject({ code: "OVER_BUDGET_NOT_CONFIRMED" });
    const o = await placeOrder(db, u, { confirmation_id: p.confirmation_id, confirm_over_budget: true }, noon);
    expect(o.total).toBe(250);
  });

  it("within budget needs no extra flag", async () => {
    const u = await makeUser(db, { budget: 300 });
    await addToCart(db, u, "r02-d01", 1, noon);
    const p = await previewOrder(db, u, noon);
    await expect(placeOrder(db, u, { confirmation_id: p.confirmation_id }, noon)).resolves.toMatchObject({ total: 140 });
  });
});

describe("shown previews in the model's message format", () => {
  it("reads confirmation ids from tool-result messages", () => {
    const messages = [
      { role: "user", content: "dosa" },
      { role: "assistant", content: [{ type: "tool-call", toolName: "preview_order", toolCallId: "1", input: {} }] },
      { role: "tool", content: [{ type: "tool-result", toolName: "preview_order", toolCallId: "1", output: { type: "json", value: { structuredContent: { confirmation_id: "cnf_b-1" } } } }] },
      { role: "assistant", content: [{ type: "tool-call", toolName: "place_order", toolCallId: "2", input: { confirmation_id: "cnf_fake" } }] },
      { role: "user", content: "yes" },
    ];
    expect([...previewIdsBefore(messages)]).toEqual(["cnf_b-1"]);
  });
});

describe("shown previews when the result is stored as text", () => {
  it("reads confirmation ids from escaped JSON text content", () => {
    const text = JSON.stringify({ confirmation_id: "cnf_T6bALujjRHvs", cart: { total: 310 } });
    const messages = [
      { role: "user", content: "the paneer one" },
      { role: "tool", content: [{ type: "tool-result", toolName: "preview_order", toolCallId: "1", output: { type: "content", value: [{ type: "text", text }] } }] },
      { role: "user", content: "yes" },
    ];
    expect([...previewIdsBefore(messages, true)]).toEqual(["cnf_T6bALujjRHvs"]);
  });
});
