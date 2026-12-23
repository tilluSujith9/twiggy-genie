import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { updateProfile } from "@/domain/auth";
import { addToCart } from "@/domain/cart";
import { cartConflicts } from "@/domain/orders";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
const noon = ist("12:00");
beforeAll(async () => { db = await seededDb(); });

describe("cartConflicts: dishes on the bill that no longer fit the profile", () => {
  it("names a dish that has a newly added allergy, and nothing when all is fine", async () => {
    const user = await makeUser(db, { diet: "veg", allergens: [] });
    await addToCart(db, user, "r02-d03", 1, noon); // Rava Idli: dairy, cashew
    await addToCart(db, user, "r02-d01", 1, noon); // Masala Dosa: no allergens
    expect(await cartConflicts(db, user, noon)).toEqual([]);
    const changed = await updateProfile(db, user.id, { diet: "veg", allergens: ["dairy"], city: "Bengaluru" });
    const found = await cartConflicts(db, changed, noon);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ dish_id: "r02-d03", name: "Rava Idli", code: "ALLERGEN" });
  });
  it("names a dish that no longer fits a stricter diet", async () => {
    const user = await makeUser(db, { diet: "veg", allergens: [] });
    await addToCart(db, user, "r02-d01", 1, noon); // not Jain-friendly
    const jain = await updateProfile(db, user.id, { diet: "jain", allergens: [], city: "Bengaluru" });
    expect((await cartConflicts(db, jain, noon)).map((c) => c.dish_id)).toEqual(["r02-d01"]);
  });
});
