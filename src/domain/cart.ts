import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { cartItems, carts, dishes, restaurants, type User } from "@/db/schema";
import { DomainError } from "./errors";
import { etaMinutes, haversineKm } from "./geo";
import { checkDish } from "./guardrails";
import { restaurantOpen } from "./hours";

export const DELIVERY_FEE = 30;
export const MAX_QUANTITY = 20;

export type CartItemView = { dish_id: string; name: string; price: number; quantity: number; line_total: number; prep_minutes: number };
export type CartView = {
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_open: boolean | null;
  items: CartItemView[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_minutes: number | null;
  budget: number | null;
  over_budget: boolean;
  cart_hash: string;
};

export function cartHash(restaurantId: string | null, items: { dish_id: string; quantity: number }[]): string {
  const body = `${restaurantId ?? ""}|${items.map((i) => `${i.dish_id}:${i.quantity}`).sort().join(",")}`;
  return createHash("sha256").update(body).digest("hex").slice(0, 32);
}

function checkQuantity(q: number, allowZero: boolean): void {
  if (!Number.isInteger(q) || q < (allowZero ? 0 : 1) || q > MAX_QUANTITY)
    throw new DomainError("INVALID_QUANTITY", `Quantity must be a whole number from ${allowZero ? 0 : 1} to ${MAX_QUANTITY}.`);
}

export async function viewCart(db: Db, user: User, now: Date = new Date()): Promise<CartView> {
  const rows = await db
    .select({ item: cartItems, dish: dishes, restaurant: restaurants })
    .from(cartItems)
    .innerJoin(dishes, eq(dishes.id, cartItems.dishId))
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
    .where(eq(cartItems.userId, user.id));
  const items = rows
    .map(({ item, dish }) => ({ dish_id: dish.id, name: dish.name, price: dish.price, quantity: item.quantity, line_total: dish.price * item.quantity, prep_minutes: dish.prepMinutes }))
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id));
  const r = rows[0]?.restaurant ?? null;
  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  const fee = items.length ? DELIVERY_FEE : 0;
  return {
    restaurant_id: r?.id ?? null,
    restaurant_name: r?.name ?? null,
    restaurant_open: r ? restaurantOpen(r, now) : null,
    items,
    subtotal,
    delivery_fee: fee,
    total: subtotal + fee,
    eta_minutes: r ? etaMinutes(Math.max(...items.map((i) => i.prep_minutes)), haversineKm(user, r)) : null,
    budget: user.defaultBudget,
    over_budget: user.defaultBudget !== null && subtotal + fee > user.defaultBudget,
    cart_hash: cartHash(r?.id ?? null, items),
  };
}

export async function addToCart(db: Db, user: User, dishId: string, quantity = 1, now: Date = new Date()): Promise<CartView> {
  checkQuantity(quantity, false);
  const [row] = await db.select({ dish: dishes, restaurant: restaurants }).from(dishes).innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId)).where(eq(dishes.id, dishId));
  if (!row || row.restaurant.city !== user.city) throw new DomainError("NOT_FOUND", `No dish with id ${dishId} delivers to ${user.city}.`);
  const { dish, restaurant } = row;
  const check = checkDish(user, dish);
  if (!check.ok) throw new DomainError(check.code, check.message);
  if (!restaurantOpen(restaurant, now))
    throw new DomainError(
      "RESTAURANT_CLOSED",
      restaurant.isOpenFlag
        ? `${restaurant.name} is closed now (hours ${restaurant.opensAt}-${restaurant.closesAt} IST).`
        : `${restaurant.name} is closed today and isn't taking orders. Suggest another restaurant.`,
    );

  // One transaction with the cart row locked, so parallel adds (models often call tools in
  // parallel) can't mix restaurants or lose a quantity.
  await db.transaction(async (tx) => {
    await tx.insert(carts).values({ userId: user.id, restaurantId: restaurant.id, updatedAt: now }).onConflictDoNothing();
    const [cart] = await tx.select().from(carts).where(eq(carts.userId, user.id)).for("update");
    const items = await tx.select().from(cartItems).where(eq(cartItems.userId, user.id));
    if (items.length && cart.restaurantId !== restaurant.id) {
      const [other] = await tx.select({ name: restaurants.name }).from(restaurants).where(eq(restaurants.id, cart.restaurantId ?? ""));
      throw new DomainError("DIFFERENT_RESTAURANT", `Your cart has items from ${other?.name ?? "another restaurant"}. Clear it before adding from ${restaurant.name}.`);
    }
    const existing = items.find((i) => i.dishId === dishId)?.quantity ?? 0;
    checkQuantity(existing + quantity, false);
    await tx.update(carts).set({ restaurantId: restaurant.id, updatedAt: now }).where(eq(carts.userId, user.id));
    await tx
      .insert(cartItems)
      .values({ userId: user.id, dishId, quantity })
      .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { quantity: sql`${cartItems.quantity} + ${quantity}` } });
  });
  return viewCart(db, user, now);
}

export async function updateCartItem(db: Db, user: User, dishId: string, quantity: number, now: Date = new Date()): Promise<CartView> {
  checkQuantity(quantity, true);
  const where = and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dishId));
  const [item] = await db.select().from(cartItems).where(where);
  if (!item) throw new DomainError("NOT_FOUND", `Dish ${dishId} is not in your cart.`);
  if (quantity === 0) await db.delete(cartItems).where(where);
  else await db.update(cartItems).set({ quantity }).where(where);
  const cart = await viewCart(db, user, now);
  if (!cart.items.length) await db.delete(carts).where(eq(carts.userId, user.id));
  return cart;
}

export async function clearCart(db: Db, user: User, now: Date = new Date()): Promise<CartView> {
  await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  await db.delete(carts).where(eq(carts.userId, user.id));
  return viewCart(db, user, now);
}
