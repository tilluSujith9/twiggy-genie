import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { updateLocation } from "@/domain/auth";
import { addToCart, viewCart } from "@/domain/cart";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
const noon = ist("12:00");
beforeAll(async () => {
  db = await seededDb();
});

describe("changing location from the header", () => {
  it("moves the user and keeps diet, allergies and budget", async () => {
    const user = await makeUser(db, { diet: "veg", allergens: ["peanut"], budget: 400 });
    const u = await updateLocation(db, user.id, { city: "Mumbai", address: "12 Hill Road, Bandra" }, noon);
    expect([u.city, u.address, u.diet, u.allergens, u.defaultBudget]).toEqual(["mumbai", "12 Hill Road, Bandra", "veg", ["peanut"], 400]);
  });
  it("clears a bill from the old city, and keeps it when the city stays", async () => {
    const user = await makeUser(db);
    await addToCart(db, user, "r02-d01", 1, noon);
    await updateLocation(db, user.id, { city: "Bengaluru", address: "New flat" }, noon);
    expect((await viewCart(db, user, noon)).items).toHaveLength(1);
    const moved = await updateLocation(db, user.id, { city: "Mumbai" }, noon);
    expect((await viewCart(db, moved, noon)).items).toHaveLength(0);
  });
  it("refuses a city Twiggy doesn't deliver to", async () => {
    const user = await makeUser(db);
    await expect(updateLocation(db, user.id, { city: "Paris" }, noon)).rejects.toThrow();
  });
});
