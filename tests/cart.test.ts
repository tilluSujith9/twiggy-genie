import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { addToCart, clearCart, updateCartItem, viewCart } from "@/domain/cart";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
const noon = ist("12:00");
beforeAll(async () => {
  db = await seededDb();
});

describe("cart", () => {
  it("rejects a dish that breaks the user's diet and leaves the cart unchanged", async () => {
    const user = await makeUser(db, { diet: "veg" });
    await expect(addToCart(db, user, "r01-d01", 1, noon)).rejects.toMatchObject({ code: "DIET_VIOLATION" });
    expect((await viewCart(db, user, noon)).items).toHaveLength(0);
  });

  it("rejects a dish containing the user's allergen", async () => {
    const user = await makeUser(db, { allergens: ["Peanuts"] });
    await expect(addToCart(db, user, "r04-d01", 1, noon)).rejects.toMatchObject({ code: "ALLERGEN" });
  });

  it("rejects a dish from a closed restaurant", async () => {
    const user = await makeUser(db, { city: "Mumbai" });
    await expect(addToCart(db, user, "r07-d01", 1, noon)).rejects.toMatchObject({ code: "RESTAURANT_CLOSED" });
  });

  it("rejects a dish from a second restaurant", async () => {
    const user = await makeUser(db);
    await addToCart(db, user, "r01-d02", 1, noon);
    await expect(addToCart(db, user, "r02-d01", 1, noon)).rejects.toMatchObject({ code: "DIFFERENT_RESTAURANT" });
  });

  it("rejects an unknown dish and a dish from another city", async () => {
    const user = await makeUser(db);
    await expect(addToCart(db, user, "nope", 1, noon)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(addToCart(db, user, "r09-d01", 1, noon)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("adds up quantities and totals with a ₹30 delivery fee", async () => {
    const user = await makeUser(db);
    await addToCart(db, user, "r01-d02", 1, noon);
    const cart = await addToCart(db, user, "r01-d02", 1, noon);
    expect(cart.items).toEqual([expect.objectContaining({ dish_id: "r01-d02", quantity: 2, price: 240, line_total: 480 })]);
    expect(cart.subtotal).toBe(480);
    expect(cart.delivery_fee).toBe(30);
    expect(cart.total).toBe(510);
    expect(cart.restaurant_id).toBe("r01");
  });

  it("updates, removes and clears items", async () => {
    const user = await makeUser(db);
    await addToCart(db, user, "r01-d02", 1, noon);
    await addToCart(db, user, "r01-d07", 1, noon);
    expect((await updateCartItem(db, user, "r01-d02", 3, noon)).items.find((i) => i.dish_id === "r01-d02")?.quantity).toBe(3);
    const removed = await updateCartItem(db, user, "r01-d02", 0, noon);
    expect(removed.items.map((i) => i.dish_id)).toEqual(["r01-d07"]);
    const cleared = await clearCart(db, user);
    expect(cleared).toMatchObject({ items: [], total: 0, delivery_fee: 0, restaurant_id: null });
  });

  it("lets the user switch restaurants after the cart empties", async () => {
    const user = await makeUser(db);
    await addToCart(db, user, "r01-d02", 1, noon);
    await updateCartItem(db, user, "r01-d02", 0, noon);
    expect((await addToCart(db, user, "r02-d01", 1, noon)).restaurant_id).toBe("r02");
  });

  it("flags carts over the user's budget", async () => {
    const user = await makeUser(db, { budget: 300 });
    expect((await addToCart(db, user, "r01-d02", 2, noon)).over_budget).toBe(true);
  });

  it("changes the cart hash when a quantity changes", async () => {
    const user = await makeUser(db);
    const a = await addToCart(db, user, "r01-d02", 1, noon);
    const b = await updateCartItem(db, user, "r01-d02", 2, noon);
    expect(a.cart_hash).not.toBe(b.cart_hash);
  });

  it("rejects silly quantities", async () => {
    const user = await makeUser(db);
    await expect(addToCart(db, user, "r01-d02", 0, noon)).rejects.toMatchObject({ code: "INVALID_QUANTITY" });
    await expect(addToCart(db, user, "r01-d02", 51, noon)).rejects.toMatchObject({ code: "INVALID_QUANTITY" });
  });
});
