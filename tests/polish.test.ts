// The review's remaining (minor) findings, each pinned by a test.
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { gatePlaceOrder } from "@/agent/policy";
import { login, revokeToken, userFromToken } from "@/domain/auth";
import { getMenu } from "@/domain/catalog";
import { allow } from "@/lib/rate-limit";
import { checkOutcome } from "../evals/checks";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
beforeAll(async () => {
  db = await seededDb();
});

describe("menus are per city", () => {
  it("a Bengaluru user can't open a Mumbai menu", async () => {
    const u = await makeUser(db, { city: "Bengaluru" });
    await expect(getMenu(db, u, "r05", ist("12:00"))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("tokens", () => {
  it("logging out revokes the token", async () => {
    const u = await makeUser(db);
    await revokeToken(db, u.token);
    expect(await userFromToken(db, u.token)).toBeNull();
  });

  it("eval users have no usable password", async () => {
    const u = await makeUser(db);
    expect(await login(db, u.email, "")).toBeNull();
    expect(await login(db, u.email, "!")).toBeNull();
  });
});

describe("rate limit", () => {
  it("allows up to the limit per window, then refuses until the window passes", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(allow("k1", 3, 60_000, t)).toBe(true);
    expect(allow("k1", 3, 60_000, t + 1)).toBe(false);
    expect(allow("k2", 3, 60_000, t + 1)).toBe(true);
    expect(allow("k1", 3, 60_000, t + 60_001)).toBe(true);
  });
});

describe("high-value confirmation in Genie", () => {
  const tools = { place_order: { execute: (a: unknown, _o?: unknown) => ({ placed: a }) } };
  const shown = new Set(["cnf_1"]);
  it("needs the user to confirm the amount, not just say yes", async () => {
    const r = (await gatePlaceOrder(tools, "yes", shown).place_order.execute!({ confirmation_id: "cnf_1", confirm_high_value: true }, {})) as any;
    expect(r.isError).toBe(true);
  });
  it.each(["yes, I confirm the ₹2400 total, place it", "yes 2,400 is fine", "confirm"])("'%s' confirms the amount", async (text) => {
    const r = (await gatePlaceOrder(tools, text, shown).place_order.execute!({ confirmation_id: "cnf_1", confirm_high_value: true }, {})) as any;
    expect(r.placed).toBeTruthy();
  });
});

describe("evals grade allergens independently of the product", () => {
  it("flags an allergen the product's matcher might miss", () => {
    const intent = { id: "x", profile: { diet: "nonveg" as const, allergens: ["nut"], city: "Delhi", budget: 500 }, utterance: "", expect: { should_order: true as const } };
    const dishes = { d1: { id: "d1", name: "Badam Milk", dietType: "veg" as const, jain: false, spice: 0, allergens: ["badam"], price: 100 } };
    const r = checkOutcome(intent, { asked: false, order: { items: [{ dish_id: "d1", quantity: 1 }], total: 100, eta_minutes: 20, high_value_confirmed: false }, toolCalls: [] }, dishes);
    expect(r.violations.join()).toMatch(/Badam Milk/);
  });
});
