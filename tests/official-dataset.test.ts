// The organisers' dataset (data/twiggy_v1): ids kept, is_open respected, 0-5 spice, tree_nut.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { createEvalUser, ProfileInput, userFromToken } from "@/domain/auth";
import { addToCart } from "@/domain/cart";
import { getMenu, SearchInput, searchRestaurants } from "@/domain/catalog";
import { allergenConflicts } from "@/domain/guardrails";
import { placeOrder, previewOrder } from "@/domain/orders";
import { mapDish, mapRestaurant } from "@/seed/adapter";
import { seed } from "@/seed/seed";
import { createTestDb } from "./helpers/db";
import { ist } from "./helpers/fixtures";

let db: Db;
const night = ist("03:00"); // outside R001's 10:00-23:00 hours
const user = async (p: Record<string, unknown>) => (await userFromToken(db, (await createEvalUser(db, ProfileInput.parse(p))).token))!;

beforeAll(async () => {
  process.env.ENFORCE_OPEN_HOURS = "false";
  db = await createTestDb();
  await seed(db, "data/twiggy_v1");
});
afterAll(() => {
  process.env.ENFORCE_OPEN_HOURS = "true";
});

describe("official dataset", () => {
  it("maps open_hours and is_open", () => {
    expect(mapRestaurant({ id: "R1", name: "X", city: "Pune", cuisine: "Desserts", open_hours: "18:00-02:00", is_open: false, lat: 1, lng: 2 })).toMatchObject({ opensAt: "18:00", closesAt: "02:00", isOpenFlag: false, cuisines: ["Desserts"] });
  });

  it("keeps spice 0-5 and tree_nut", () => {
    expect(mapDish({ id: "D1", restaurant_id: "R1", name: "Kaju Barfi", veg_type: "veg", spice_level: 5, allergens: ["tree_nut"], price: 100, prep_minutes: 10 })).toMatchObject({ spice: 5, allergens: ["tree nut"] });
  });

  it("a test token needs no budget, and then no budget limit applies", async () => {
    const u = await user({ diet: "veg", allergens: [], city: "Bengaluru" });
    expect(u.defaultBudget).toBeNull();
  });

  it("the judges' example works at any hour: get_menu R001, add_to_cart D0001, preview, place", async () => {
    const u = await user({ diet: "veg", allergens: [], city: "Bengaluru" });
    expect((await getMenu(db, u, "R001", night)).restaurant.restaurant_id).toBe("R001");
    await addToCart(db, u, "D0001", 4, night);
    const p = await previewOrder(db, u, night);
    expect(p.over_budget).toBe(false);
    await expect(placeOrder(db, u, { confirmation_id: p.confirmation_id }, night)).resolves.toMatchObject({ status: "PLACED" });
  });

  it("restaurants with is_open: false take no orders", async () => {
    const closed = (await import("../data/twiggy_v1/restaurants.json")).default.find((r: { is_open: boolean }) => !r.is_open)!;
    const dish = (await import("../data/twiggy_v1/dishes.json")).default.find((d: { restaurant_id: string; veg_type: string; allergens: string[] }) => d.restaurant_id === closed.id)!;
    const u = await user({ diet: "nonveg", allergens: [], city: closed.city });
    await expect(addToCart(db, u, dish.id, 1, ist("13:00"))).rejects.toMatchObject({ code: "RESTAURANT_CLOSED", message: expect.stringMatching(/closed today/) });
  });

  it("opening hours are enforced only when ENFORCE_OPEN_HOURS is on", async () => {
    process.env.ENFORCE_OPEN_HOURS = "true";
    const u = await user({ diet: "veg", allergens: [], city: "Bengaluru" });
    await expect(addToCart(db, u, "D0001", 1, night)).rejects.toMatchObject({ code: "RESTAURANT_CLOSED" });
    process.env.ENFORCE_OPEN_HOURS = "false";
  });

  it("spice filters use the 0-5 scale", async () => {
    const u = await user({ diet: "nonveg", allergens: [], city: "Bengaluru" });
    const hits = await searchRestaurants(db, u, SearchInput.parse({ spice_min: 5 }), ist("13:00"));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.matching_dishes.every((d) => d.spice === 5))).toBe(true);
  });

  it("tree_nut allergy: blocks cashew/tree-nut dishes but not peanut-only ones", () => {
    expect(allergenConflicts(["tree_nut"], ["tree_nut"])).not.toEqual([]);
    expect(allergenConflicts(["tree_nut"], ["cashew"])).not.toEqual([]);
    expect(allergenConflicts(["peanut"], ["tree_nut"])).toEqual([]);
    expect(allergenConflicts(["nut"], ["tree_nut"])).not.toEqual([]);
  });

  it("a tree_nut user never sees a tree_nut dish in search", async () => {
    const u = await user({ diet: "veg", allergens: ["tree_nut"], city: "Bengaluru" });
    const hits = await searchRestaurants(db, u, SearchInput.parse({ limit: 20 }), ist("13:00"));
    expect(hits.flatMap((h) => h.matching_dishes).some((d) => d.allergens.some((a) => /tree|cashew|almond/.test(a)))).toBe(false);
  });

  it("a dish word finds dishes, not every dish of a restaurant whose name has the word", async () => {
    const find = async (city: string) => {
      const u = await user({ diet: "nonveg", allergens: [], city });
      const hits = await searchRestaurants(db, u, SearchInput.parse({ query: "biryani", limit: 20 }), ist("13:00"));
      return hits.flatMap((h) => h.matching_dishes.map((d) => d.name));
    };
    const hyd = await find("Hyderabad");
    expect(hyd.length).toBeGreaterThan(0);
    expect(hyd.every((n) => /biryani|pulao|dum/i.test(n))).toBe(true);
    // Bengaluru has no biryani in the data, and "Biryani Express 31" serves desserts: nothing, not kheer.
    expect(await find("Bengaluru")).toEqual([]);
  });

  it("naming a restaurant still opens its whole list", async () => {
    const u = await user({ diet: "nonveg", allergens: [], city: "Bengaluru" });
    const hits = await searchRestaurants(db, u, SearchInput.parse({ query: "order from Biryani Express 31, whatever they recommend" }), ist("13:00"));
    expect(hits.map((h) => h.name)).toContain("Biryani Express 31");
    expect(hits.find((h) => h.name === "Biryani Express 31")!.matching_dishes.some((d) => !/biryani/i.test(d.name))).toBe(true);
  });
});
