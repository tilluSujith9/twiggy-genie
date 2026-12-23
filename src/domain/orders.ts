import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { cartItems, carts, confirmations, dishes, orders, restaurants, type Order, type User, groupLinks } from "@/db/schema";
import { viewCart, type CartView } from "./cart";
import { DomainError } from "./errors";
import { checkDish, HIGH_VALUE_THRESHOLD } from "./guardrails";
import { isOpen } from "./hours";
import { deliveryTime, statusAt, timeline, type OrderStatus } from "./lifecycle";

export const CONFIRMATION_TTL_MS = 5 * 60 * 1000;
const id = (prefix: string) => `${prefix}_${randomBytes(9).toString("base64url")}`;

export type PreviewView = {
  confirmation_id: string;
  expires_at: string;
  cart: CartView;
  high_value: boolean;
  over_budget: boolean;
  delivery_address: string;
  message: string;
};

export type OrderView = {
  order_id: string;
  status: OrderStatus;
  restaurant_id: string;
  restaurant_name: string;
  items: { dish_id: string; name: string; price: number; quantity: number }[];
  total: number;
  placed_at: string;
  eta_minutes: number;
  estimated_delivery_at: string;
  timeline: { status: OrderStatus; at: string }[];
  can_cancel: boolean;
};

/** Re-checks a cart against every rule before it can be previewed or placed. */
async function assertOrderable(db: Db, user: User, cart: CartView): Promise<void> {
  if (!cart.items.length || !cart.restaurant_id) throw new DomainError("EMPTY_CART", "Your cart is empty.");
  if (!cart.restaurant_open) throw new DomainError("RESTAURANT_CLOSED", `${cart.restaurant_name} is closed now.`);
  const rows = await db.select().from(dishes).where(eq(dishes.restaurantId, cart.restaurant_id));
  for (const item of cart.items) {
    const dish = rows.find((d) => d.id === item.dish_id);
    if (!dish) throw new DomainError("DIFFERENT_RESTAURANT", `${item.name} is not from ${cart.restaurant_name}. Clear the cart and add dishes from one restaurant.`);
    const check = checkDish(user, dish);
    if (!check.ok) throw new DomainError(check.code, check.message);
  }
}

/** Dishes on the bill that the profile no longer allows (e.g. after adding an allergy). Checkout refuses them too. */
export async function cartConflicts(db: Db, user: User, now: Date = new Date()): Promise<{ dish_id: string; name: string; code: string; message: string }[]> {
  const cart = await viewCart(db, user, now);
  if (!cart.items.length || !cart.restaurant_id) return [];
  const rows = await db.select().from(dishes).where(eq(dishes.restaurantId, cart.restaurant_id));
  const out: { dish_id: string; name: string; code: string; message: string }[] = [];
  for (const item of cart.items) {
    const dish = rows.find((d) => d.id === item.dish_id);
    if (!dish) continue;
    const check = checkDish(user, dish);
    if (!check.ok) out.push({ dish_id: item.dish_id, name: item.name, code: check.code, message: check.message });
  }
  return out;
}

export async function previewOrder(db: Db, user: User, now: Date = new Date()): Promise<PreviewView> {
  const cart = await viewCart(db, user, now);
  await assertOrderable(db, user, cart);
  const highValue = cart.total > HIGH_VALUE_THRESHOLD;
  const confirmationId = id("cnf");
  const expiresAt = new Date(now.getTime() + CONFIRMATION_TTL_MS);
  await db.insert(confirmations).values({ id: confirmationId, userId: user.id, cartHash: cart.cart_hash, total: cart.total, highValue, createdAt: now, expiresAt });
  const lines = cart.items.map((i) => `${i.quantity} x ${i.name} (₹${i.line_total})`).join(", ");
  const notes = [
    highValue ? `This order is above ₹${HIGH_VALUE_THRESHOLD}: the user must confirm the amount again, then call place_order with confirm_high_value: true.` : "",
    cart.over_budget ? `This is over the user's budget of ₹${user.defaultBudget}: tell them, and if they still want it, call place_order with confirm_over_budget: true.` : "",
  ].filter(Boolean);
  return {
    confirmation_id: confirmationId,
    expires_at: expiresAt.toISOString(),
    cart,
    high_value: highValue,
    over_budget: cart.over_budget,
    delivery_address: user.address ?? `${user.city} (city centre)`,
    message: `${cart.restaurant_name}: ${lines}. Total ₹${cart.total} incl. ₹${cart.delivery_fee} delivery, about ${cart.eta_minutes} min. Show this to the user and place the order only after they say yes. ${notes.join(" ")}`.trim(),
  };
}

function toView(o: Order, restaurantName: string, now: Date): OrderView {
  const status = statusAt(o, now);
  return {
    order_id: o.id,
    status,
    restaurant_id: o.restaurantId,
    restaurant_name: restaurantName,
    items: o.items.map(({ dish_id, name, price, quantity }) => ({ dish_id, name, price, quantity })),
    total: o.total,
    placed_at: o.placedAt.toISOString(),
    eta_minutes: o.etaMinutes,
    estimated_delivery_at: deliveryTime(o).toISOString(),
    timeline: timeline(o, now),
    can_cancel: ["PLACED", "ACCEPTED", "PREPARING"].includes(status),
  };
}

export async function placeOrder(db: Db, user: User, input: { confirmation_id: string; confirm_high_value?: boolean; confirm_over_budget?: boolean }, now: Date = new Date()): Promise<OrderView> {
  const [c] = await db.select().from(confirmations).where(and(eq(confirmations.id, input.confirmation_id), eq(confirmations.userId, user.id)));
  if (!c) throw new DomainError("INVALID_CONFIRMATION", "Unknown confirmation id. Call preview_order first and show the user the preview.");
  if (c.usedAt) throw new DomainError("CONFIRMATION_USED", "This confirmation id was already used. Call preview_order again.");
  if (c.expiresAt <= now) throw new DomainError("CONFIRMATION_EXPIRED", "This confirmation id has expired (5 minutes). Call preview_order again.");
  const cart = await viewCart(db, user, now);
  if (cart.cart_hash !== c.cartHash || cart.total !== c.total)
    throw new DomainError("CART_CHANGED", "The cart changed after the preview. Call preview_order again and show the user the new total.");
  if (c.highValue && input.confirm_high_value !== true)
    throw new DomainError("HIGH_VALUE_NOT_CONFIRMED", `The total ₹${c.total} is above ₹${HIGH_VALUE_THRESHOLD}. Ask the user to confirm this amount, then pass confirm_high_value: true.`);
  if (user.defaultBudget !== null && cart.total > user.defaultBudget && input.confirm_over_budget !== true)
    throw new DomainError("OVER_BUDGET_NOT_CONFIRMED", `The total ₹${cart.total} is over the user's budget of ₹${user.defaultBudget}. Ask whether they want to go over it, then pass confirm_over_budget: true.`);
  await assertOrderable(db, user, cart);

  const orderId = id("ord");
  const order = await db.transaction(async (tx) => {
    // Placing an order uses up every open preview of this user, so two previews of one cart can't
    // become two orders.
    const used = await tx
      .update(confirmations)
      .set({ usedAt: now })
      .where(and(eq(confirmations.userId, user.id), isNull(confirmations.usedAt)))
      .returning({ id: confirmations.id });
    if (!used.some((u) => u.id === c.id)) throw new DomainError("CONFIRMATION_USED", "This confirmation id was already used.");
    const [o] = await tx
      .insert(orders)
      .values({
        id: orderId,
        userId: user.id,
        restaurantId: cart.restaurant_id!,
        items: cart.items.map(({ dish_id, name, price, quantity, prep_minutes }) => ({ dish_id, name, price, quantity, prep_minutes })),
        total: cart.total,
        etaMinutes: cart.eta_minutes!,
        maxPrepMinutes: Math.max(...cart.items.map((i) => i.prep_minutes)),
        placedAt: now,
        confirmationId: c.id,
      })
      .returning();
    await tx.delete(cartItems).where(eq(cartItems.userId, user.id));
    await tx.delete(carts).where(eq(carts.userId, user.id));
    // A live group link now shows this order to the friends and stops taking dishes.
    await tx.update(groupLinks).set({ placedOrderId: orderId }).where(and(eq(groupLinks.hostId, user.id), isNull(groupLinks.placedOrderId), gt(groupLinks.expiresAt, now)));
    return o;
  });
  return toView(order, cart.restaurant_name!, now);
}

async function findOrder(db: Db, user: User, orderId?: string) {
  const where = orderId ? and(eq(orders.userId, user.id), eq(orders.id, orderId)) : eq(orders.userId, user.id);
  const [row] = await db.select({ order: orders, name: restaurants.name }).from(orders).innerJoin(restaurants, eq(restaurants.id, orders.restaurantId)).where(where).orderBy(desc(orders.placedAt)).limit(1);
  if (!row) throw new DomainError("NOT_FOUND", orderId ? `No order ${orderId} on your account.` : "You have no orders yet.");
  return row;
}

export async function trackOrder(db: Db, user: User, orderId?: string, now: Date = new Date()): Promise<OrderView> {
  const { order, name } = await findOrder(db, user, orderId);
  return toView(order, name, now);
}

export async function cancelOrder(db: Db, user: User, orderId: string, now: Date = new Date()): Promise<OrderView> {
  const { order, name } = await findOrder(db, user, orderId);
  const status = statusAt(order, now);
  if (!["PLACED", "ACCEPTED", "PREPARING"].includes(status)) throw new DomainError("CANNOT_CANCEL", `Order is ${status} and can no longer be cancelled.`);
  const [updated] = await db.update(orders).set({ cancelledAt: now }).where(eq(orders.id, order.id)).returning();
  return toView(updated, name, now);
}

export async function listOrders(db: Db, user: User, limit = 10, now: Date = new Date()): Promise<OrderView[]> {
  const rows = await db.select({ order: orders, name: restaurants.name }).from(orders).innerJoin(restaurants, eq(restaurants.id, orders.restaurantId)).where(eq(orders.userId, user.id)).orderBy(desc(orders.placedAt)).limit(limit);
  return rows.map((r) => toView(r.order, r.name, now));
}
