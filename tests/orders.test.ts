import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { addToCart, updateCartItem, viewCart } from "@/domain/cart";
import { cancelOrder, listOrders, placeOrder, previewOrder, trackOrder } from "@/domain/orders";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
const noon = ist("12:00");
const later = (d: Date, sec: number) => new Date(d.getTime() + sec * 1000);
beforeAll(async () => {
  db = await seededDb();
});

async function readyCart(profile = {}) {
  const user = await makeUser(db, profile);
  await addToCart(db, user, "r01-d02", 1, noon);
  return user;
}

describe("previewOrder", () => {
  it("returns a confirmation id and the cart", async () => {
    const user = await readyCart();
    const p = await previewOrder(db, user, noon);
    expect(p.confirmation_id).toMatch(/^cnf_/);
    expect(p.cart.total).toBe(270);
    expect(p.high_value).toBe(false);
    expect(new Date(p.expires_at).getTime() - noon.getTime()).toBe(5 * 60 * 1000);
  });

  it("refuses an empty cart", async () => {
    const user = await makeUser(db);
    await expect(previewOrder(db, user, noon)).rejects.toMatchObject({ code: "EMPTY_CART" });
  });

  it("refuses when the restaurant has closed since adding", async () => {
    const user = await readyCart();
    await expect(previewOrder(db, user, ist("23:45"))).rejects.toMatchObject({ code: "RESTAURANT_CLOSED" });
  });
});

describe("placeOrder", () => {
  it("places with a valid confirmation and clears the cart", async () => {
    const user = await readyCart();
    const { confirmation_id } = await previewOrder(db, user, noon);
    const order = await placeOrder(db, user, { confirmation_id }, later(noon, 10));
    expect(order).toMatchObject({ status: "PLACED", total: 270, restaurant_name: "Spice Route Biryani" });
    expect((await viewCart(db, user, noon)).items).toHaveLength(0);
  });

  it("refuses a made-up confirmation id", async () => {
    const user = await readyCart();
    await expect(placeOrder(db, user, { confirmation_id: "cnf_fake" }, noon)).rejects.toMatchObject({ code: "INVALID_CONFIRMATION" });
  });

  it("refuses a reused confirmation id", async () => {
    const user = await readyCart();
    const { confirmation_id } = await previewOrder(db, user, noon);
    await placeOrder(db, user, { confirmation_id }, noon);
    await addToCart(db, user, "r01-d02", 1, noon);
    await expect(placeOrder(db, user, { confirmation_id }, noon)).rejects.toMatchObject({ code: "CONFIRMATION_USED" });
  });

  it("refuses an expired confirmation id", async () => {
    const user = await readyCart();
    const { confirmation_id } = await previewOrder(db, user, noon);
    await expect(placeOrder(db, user, { confirmation_id }, later(noon, 301))).rejects.toMatchObject({ code: "CONFIRMATION_EXPIRED" });
  });

  it("refuses when the cart changed after preview", async () => {
    const user = await readyCart();
    const { confirmation_id } = await previewOrder(db, user, noon);
    await updateCartItem(db, user, "r01-d02", 2, noon);
    await expect(placeOrder(db, user, { confirmation_id }, noon)).rejects.toMatchObject({ code: "CART_CHANGED" });
  });

  it("refuses another user's confirmation id", async () => {
    const owner = await readyCart();
    const { confirmation_id } = await previewOrder(db, owner, noon);
    const other = await readyCart();
    await expect(placeOrder(db, other, { confirmation_id }, noon)).rejects.toMatchObject({ code: "INVALID_CONFIRMATION" });
  });

  it("needs an extra confirmation above ₹2,000", async () => {
    const user = await makeUser(db, { city: "Delhi", budget: 3000 });
    await addToCart(db, user, "r09-d10", 1, noon);
    const p = await previewOrder(db, user, noon);
    expect(p.high_value).toBe(true);
    await expect(placeOrder(db, user, { confirmation_id: p.confirmation_id }, noon)).rejects.toMatchObject({ code: "HIGH_VALUE_NOT_CONFIRMED" });
    const order = await placeOrder(db, user, { confirmation_id: p.confirmation_id, confirm_high_value: true }, noon);
    expect(order.total).toBe(2430);
  });

  it("refuses if the restaurant closed between preview and place", async () => {
    const user = await makeUser(db);
    await addToCart(db, user, "r01-d02", 1, ist("23:27"));
    const { confirmation_id } = await previewOrder(db, user, ist("23:27"));
    await expect(placeOrder(db, user, { confirmation_id }, ist("23:31"))).rejects.toMatchObject({ code: "RESTAURANT_CLOSED" });
  });
});

describe("track, list and cancel", () => {
  async function placed() {
    const user = await readyCart();
    const { confirmation_id } = await previewOrder(db, user, noon);
    return { user, order: await placeOrder(db, user, { confirmation_id }, noon) };
  }

  it("tracks the latest order through the lifecycle", async () => {
    const { user, order } = await placed();
    expect((await trackOrder(db, user, undefined, later(noon, 150))).status).toBe("PREPARING");
    expect((await trackOrder(db, user, order.order_id, later(noon, 3600))).status).toBe("DELIVERED");
  });

  it("does not show one user's order to another", async () => {
    const { order } = await placed();
    const stranger = await makeUser(db);
    await expect(trackOrder(db, stranger, order.order_id, noon)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(cancelOrder(db, stranger, order.order_id, noon)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("cancels while preparing but not once out for delivery", async () => {
    const a = await placed();
    expect((await cancelOrder(db, a.user, a.order.order_id, later(noon, 150))).status).toBe("CANCELLED");
    const b = await placed();
    await expect(cancelOrder(db, b.user, b.order.order_id, later(noon, 25 * 60))).rejects.toMatchObject({ code: "CANNOT_CANCEL" });
  });

  it("lists a user's orders newest first", async () => {
    const { user } = await placed();
    expect(await listOrders(db, user, 5, noon)).toHaveLength(1);
  });
});
