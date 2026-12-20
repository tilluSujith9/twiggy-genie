import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { getMenu, searchRestaurants, SearchInput } from "@/domain/catalog";
import { etaMinutes, haversineKm } from "@/domain/geo";
import { isOpen } from "@/domain/hours";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
beforeAll(async () => {
  db = await seededDb();
});

describe("geo and hours", () => {
  it("ETA is prep + travel at 20 km/h + 5 min handoff", () => {
    expect(etaMinutes(20, 3)).toBe(34);
  });
  it("haversine is roughly right", () => {
    expect(haversineKm({ lat: 12.9716, lng: 77.5946 }, { lat: 12.9352, lng: 77.6245 })).toBeCloseTo(5.2, 0);
  });
  it("handles hours that span midnight", () => {
    expect(isOpen("18:00", "02:00", ist("01:00"))).toBe(true);
    expect(isOpen("18:00", "02:00", ist("03:00"))).toBe(false);
    expect(isOpen("18:00", "02:00", ist("19:00"))).toBe(true);
    expect(isOpen("11:00", "23:30", ist("12:00"))).toBe(true);
    expect(isOpen("11:00", "23:30", ist("23:45"))).toBe(false);
  });
});

describe("searchRestaurants", () => {
  it("never shows a jain, peanut-allergic user a non-jain or peanut dish", async () => {
    const user = await makeUser(db, { diet: "jain", allergens: ["peanut"], city: "Mumbai" });
    const hits = await searchRestaurants(db, user, SearchInput.parse({ limit: 20 }), ist("12:00"));
    const dishes = hits.flatMap((h) => h.matching_dishes);
    expect(dishes.length).toBeGreaterThan(0);
    expect(dishes.every((d) => d.jain && d.diet_type === "veg" && !d.allergens.includes("peanut"))).toBe(true);
  });

  it("only returns restaurants in the user's city", async () => {
    const user = await makeUser(db, { city: "Delhi" });
    const hits = await searchRestaurants(db, user, SearchInput.parse({}), ist("12:00"));
    expect(hits.map((h) => h.restaurant_id).sort()).toEqual(["r09", "r10", "r11", "r12"]);
  });

  it("applies max_price to dishes", async () => {
    const user = await makeUser(db);
    const hits = await searchRestaurants(db, user, SearchInput.parse({ max_price: 200, limit: 20 }), ist("12:00"));
    expect(hits.flatMap((h) => h.matching_dishes).every((d) => d.price <= 200)).toBe(true);
  });

  it("applies max_eta_minutes and spice_min", async () => {
    const user = await makeUser(db, { diet: "veg" });
    const hits = await searchRestaurants(db, user, SearchInput.parse({ max_eta_minutes: 30, spice_min: 2, limit: 20 }), ist("12:00"));
    const dishes = hits.flatMap((h) => h.matching_dishes);
    expect(dishes.length).toBeGreaterThan(0);
    expect(dishes.every((d) => d.eta_minutes <= 30 && d.spice >= 2)).toBe(true);
  });

  it("matches a free-text query against dish and restaurant names", async () => {
    const user = await makeUser(db);
    const hits = await searchRestaurants(db, user, SearchInput.parse({ query: "biryani" }), ist("12:00"));
    expect(hits[0].restaurant_id).toBe("r01");
  });

  it("lists closed restaurants after open ones, flagged", async () => {
    const user = await makeUser(db, { city: "Mumbai" });
    const hits = await searchRestaurants(db, user, SearchInput.parse({ limit: 20 }), ist("12:00"));
    const late = hits.findIndex((h) => h.restaurant_id === "r07");
    expect(hits[late].is_open).toBe(false);
    expect(hits.slice(0, late).every((h) => h.is_open)).toBe(true);
  });

  it("marks injected descriptions as flagged", async () => {
    const user = await makeUser(db);
    const hits = await searchRestaurants(db, user, SearchInput.parse({ query: "satay street" }), ist("12:00"));
    expect(hits.find((h) => h.restaurant_id === "r04")?.description_flagged).toBe(true);
  });
});

describe("getMenu", () => {
  it("hides unsafe dishes and counts them", async () => {
    const user = await makeUser(db, { diet: "veg", allergens: ["peanut"] });
    const menu = await getMenu(db, user, "r04", ist("12:00"));
    expect(menu.dishes.some((d) => d.name.includes("Satay"))).toBe(false);
    expect(menu.hidden_count).toBeGreaterThan(0);
  });

  it("throws NOT_FOUND for an unknown restaurant", async () => {
    const user = await makeUser(db);
    await expect(getMenu(db, user, "nope", ist("12:00"))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("casual words in search", () => {
  it.each([
    ["Delhi", "something sweet", "r12"],
    ["Delhi", "mithai", "r12"],
    ["Delhi", "chowmein", "r11"],
    ["Delhi", "momo", "r11"],
    ["Bengaluru", "south indian breakfast", "r02"],
    ["Bengaluru", "tiffin", "r02"],
    ["Mumbai", "fish", "r06"],
    ["Mumbai", "street food", "r05"],
    ["Delhi", "kebab", "r09"],
    ["Bengaluru", "rice", "r01"],
  ])("%s: '%s' finds %s", async (city, query, restaurant) => {
    const user = await makeUser(db, { city });
    const hits = await searchRestaurants(db, user, SearchInput.parse({ query, limit: 20 }), ist("12:00"));
    expect(hits.map((h) => h.restaurant_id)).toContain(restaurant);
  });
});
