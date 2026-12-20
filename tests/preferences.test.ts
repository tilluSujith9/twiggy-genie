import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { addToCart } from "@/domain/cart";
import { cancelOrder, placeOrder, previewOrder } from "@/domain/orders";
import { usualOrder } from "@/domain/preferences";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
beforeAll(async () => {
  db = await seededDb();
});

async function order(user: Awaited<ReturnType<typeof makeUser>>, dishId: string, qty: number, at: Date) {
  await addToCart(db, user, dishId, qty, at);
  const { confirmation_id } = await previewOrder(db, user, at);
  return placeOrder(db, user, { confirmation_id }, at);
}

const nextDay = new Date(ist("12:00").getTime() + 24 * 3600 * 1000);

describe("usualOrder", () => {
  it("returns the restaurant and dishes ordered at least twice and delivered", async () => {
    const user = await makeUser(db);
    await order(user, "r02-d01", 2, ist("12:00"));
    await order(user, "r02-d01", 2, ist("13:00"));
    await order(user, "r01-d02", 1, ist("14:00"));
    const usual = await usualOrder(db, user, nextDay);
    expect(usual).toMatchObject({ restaurant_id: "r02", restaurant_name: "Green Leaf Udupi", times: 2, items: [{ dish_id: "r02-d01", name: "Masala Dosa", quantity: 2 }] });
  });

  it("is null with fewer than two delivered orders from one place", async () => {
    const user = await makeUser(db);
    await order(user, "r02-d01", 1, ist("12:00"));
    expect(await usualOrder(db, user, nextDay)).toBeNull();
  });

  it("ignores cancelled orders", async () => {
    const user = await makeUser(db);
    await order(user, "r02-d01", 1, ist("12:00"));
    const second = await order(user, "r02-d01", 1, ist("13:00"));
    await cancelOrder(db, user, second.order_id, ist("13:01"));
    expect(await usualOrder(db, user, nextDay)).toBeNull();
  });

  it("drops dishes the user can no longer eat", async () => {
    const user = await makeUser(db, { allergens: ["dairy"] });
    await order(user, "r02-d01", 1, ist("12:00"));
    await order(user, "r02-d01", 1, ist("13:00"));
    const changed = { ...user, allergens: ["dairy"], diet: "jain" as const };
    expect(await usualOrder(db, changed, nextDay)).toBeNull();
  });
});
