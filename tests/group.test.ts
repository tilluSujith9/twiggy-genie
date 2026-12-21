import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { addToCart, viewCart } from "@/domain/cart";
import { addAsGuest, groupView, startGroup } from "@/domain/group";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
const noon = ist("12:00");
beforeAll(async () => {
  db = await seededDb();
});

describe("group orders", () => {
  it("a friend's dish lands in the host's cart, with their name on it", async () => {
    const host = await makeUser(db, { diet: "veg" });
    await addToCart(db, host, "r02-d01", 1, noon);
    const { code } = await startGroup(db, host, noon);
    await addAsGuest(db, code, "Asha", "r02-d04", 2, noon);
    expect((await viewCart(db, host, noon)).items.map((i) => [i.dish_id, i.quantity])).toEqual([["r02-d01", 1], ["r02-d04", 2]]);
    const view = await groupView(db, code, noon);
    expect(view.added).toEqual([{ name: "Asha", dish: "Medu Vada", quantity: 2 }]);
    expect(view.restaurant?.restaurant_id).toBe("r02");
  });

  it("a friend can't add what breaks the host's diet or allergies", async () => {
    const host = await makeUser(db, { diet: "veg", allergens: ["cashew"] });
    await addToCart(db, host, "r02-d01", 1, noon);
    const { code } = await startGroup(db, host, noon);
    await expect(addAsGuest(db, code, "Ravi", "r01-d01", 1, noon)).rejects.toMatchObject({ code: "DIET_VIOLATION" });
    await expect(addAsGuest(db, code, "Ravi", "r02-d03", 1, noon)).rejects.toMatchObject({ code: "ALLERGEN" });
    expect((await groupView(db, code, noon)).added).toEqual([]);
  });

  it("the menu friends see hides what the host can't have", async () => {
    const host = await makeUser(db, { diet: "veg", allergens: ["cashew"] });
    await addToCart(db, host, "r02-d01", 1, noon);
    const { code } = await startGroup(db, host, noon);
    const ids = (await groupView(db, code, noon)).menu.map((d) => d.dish_id);
    expect(ids).toContain("r02-d04");
    expect(ids).not.toContain("r02-d03");
  });

  it("a link expires after 3 hours, and an unknown code is refused", async () => {
    const host = await makeUser(db);
    await addToCart(db, host, "r02-d01", 1, noon);
    const { code } = await startGroup(db, host, noon);
    await expect(addAsGuest(db, code, "Asha", "r02-d04", 1, ist("15:01"))).rejects.toMatchObject({ code: "GROUP_EXPIRED" });
    await expect(groupView(db, "nope", noon)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("starting again while a link is live returns the same link", async () => {
    const host = await makeUser(db);
    const a = await startGroup(db, host, noon);
    expect((await startGroup(db, host, ist("12:30"))).code).toBe(a.code);
  });

  it("a friend needs a name", async () => {
    const host = await makeUser(db);
    await addToCart(db, host, "r02-d01", 1, noon);
    const { code } = await startGroup(db, host, noon);
    await expect(addAsGuest(db, code, "  ", "r02-d04", 1, noon)).rejects.toMatchObject({ code: "BAD_NAME" });
  });

  it("with an empty cart, friends are told to wait for the host to pick a restaurant", async () => {
    const host = await makeUser(db);
    const { code } = await startGroup(db, host, noon);
    const view = await groupView(db, code, noon);
    expect(view.restaurant).toBeNull();
    expect(view.menu).toEqual([]);
  });
});

describe("group menu", () => {
  it("lists each dish name once, cheapest first", async () => {
    const { uniqueMenu } = await import("@/components/groupMenu");
    const d = (dish_id: string, name: string, price: number) => ({ dish_id, name, price });
    expect(uniqueMenu([d("a", "Medu Vada", 343), d("b", "Medu Vada", 286), d("c", "Rava Upma", 228)]).map((x) => x.dish_id)).toEqual(["c", "b"]);
  });
});
