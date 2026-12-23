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

describe("group shares and the split", () => {
  it("shows who added what and splits food plus delivery per person", async () => {
    const { hostGroup } = await import("@/domain/group");
    const host = await makeUser(db, { name: "Asha Rao" } as never);
    await addToCart(db, host, "r02-d01", 1, noon);
    const { code } = await startGroup(db, host, noon);
    await addAsGuest(db, code, "Ravi", "r02-d04", 2, noon);
    await addAsGuest(db, code, "Meera", "r02-d04", 1, noon);
    const cart = await viewCart(db, host, noon);
    const price = (id: string) => cart.items.find((i) => i.dish_id === id)!.price;
    const g = (await hostGroup(db, host, noon))!;
    expect(g.lines.find((l) => l.dish_id === "r02-d04")!.by).toEqual([{ name: "Ravi", quantity: 2 }, { name: "Meera", quantity: 1 }]);
    expect(g.people).toEqual([
      { name: "You", food: price("r02-d01"), delivery: 10, total: price("r02-d01") + 10 },
      { name: "Ravi", food: 2 * price("r02-d04"), delivery: 10, total: 2 * price("r02-d04") + 10 },
      { name: "Meera", food: price("r02-d04"), delivery: 10, total: price("r02-d04") + 10 },
    ]);
  });

  it("when the host lowers a friend's dish, friends keep their share first and the host's goes", async () => {
    const { hostGroup } = await import("@/domain/group");
    const { updateCartItem } = await import("@/domain/cart");
    const host = await makeUser(db);
    await addToCart(db, host, "r02-d04", 1, noon);
    const { code } = await startGroup(db, host, noon);
    await addAsGuest(db, code, "Ravi", "r02-d04", 1, noon);
    await updateCartItem(db, host, "r02-d04", 1, noon);
    const g = (await hostGroup(db, host, noon))!;
    expect(g.people.map((p) => [p.name, p.food > 0])).toEqual([["You", false], ["Ravi", true]]);
  });

  it("placing the order closes the link, and friends see the order and their share", async () => {
    const { previewOrder, placeOrder } = await import("@/domain/orders");
    const host = await makeUser(db);
    await addToCart(db, host, "r02-d01", 1, noon);
    const { code } = await startGroup(db, host, noon);
    await addAsGuest(db, code, "Ravi", "r02-d04", 1, noon);
    const p = await previewOrder(db, host, noon);
    const o = await placeOrder(db, host, { confirmation_id: p.confirmation_id }, noon);
    const view = await groupView(db, code, noon);
    expect(view.order?.order_id).toBe(o.order_id);
    expect(view.order?.status).toBe("PLACED");
    expect(view.people.map((x) => x.name)).toEqual(["Your friend", "Ravi"]);
    await expect(addAsGuest(db, code, "Ravi", "r02-d04", 1, noon)).rejects.toMatchObject({ code: "GROUP_EXPIRED" });
    // The host's next order starts a fresh group.
    expect((await startGroup(db, host, noon)).code).not.toBe(code);
  });
});

describe("the server decides whether a group link is still open", () => {
  it("says open until the link expires, whatever the visitor's clock says", async () => {
    const { seededDb, makeUser, ist } = await import("./helpers/fixtures");
    const db = await seededDb();
    const host = await makeUser(db);
    const start = ist("12:00");
    const { code } = await startGroup(db, host, start);
    expect((await groupView(db, code, start)).open).toBe(true);
    expect((await groupView(db, code, new Date(start.getTime() + 4 * 3600_000))).open).toBe(false);
  });
});
