import { randomBytes } from "node:crypto";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { dishes, groupAdds, groupLinks, users, type User } from "@/db/schema";
import { addToCart, DELIVERY_FEE, viewCart, type CartView } from "./cart";
import { getMenu } from "./catalog";
import { DomainError } from "./errors";
import { trackOrder, type OrderView } from "./orders";

/** How long a shared link works. */
export const GROUP_HOURS = 3;

type Item = { dish_id: string; name: string; price: number; quantity: number };
export type Line = { dish_id: string; by: { name: string; quantity: number }[] };
export type Share = { name: string; food: number; delivery: number; total: number };

export type GroupView = {
  host: string;
  expires_at: string; open: boolean;
  restaurant: { restaurant_id: string; name: string } | null;
  menu: Awaited<ReturnType<typeof getMenu>>["dishes"];
  cart: CartView;
  added: { name: string; dish: string; quantity: number }[];
  /** Each person's food and their part of the delivery fee. */
  people: Share[];
  /** Once the host has placed it: the order, with live status. */
  order: OrderView | null;
};

const live = (hostId: string, now: Date) => and(eq(groupLinks.hostId, hostId), gt(groupLinks.expiresAt, now), isNull(groupLinks.placedOrderId));

/** The host's live link, or a new one. The code is the only key: whoever has it can add dishes. */
export async function startGroup(db: Db, host: User, now: Date = new Date()): Promise<{ code: string; expires_at: string }> {
  const [current] = await db.select().from(groupLinks).where(live(host.id, now));
  if (current) return { code: current.code, expires_at: current.expiresAt.toISOString() };
  const code = randomBytes(12).toString("base64url");
  const expiresAt = new Date(now.getTime() + GROUP_HOURS * 3600_000);
  await db.insert(groupLinks).values({ code, hostId: host.id, createdAt: now, expiresAt });
  return { code, expires_at: expiresAt.toISOString() };
}

async function linkAndHost(db: Db, code: string) {
  const [row] = await db.select({ link: groupLinks, host: users }).from(groupLinks).innerJoin(users, eq(users.id, groupLinks.hostId)).where(eq(groupLinks.code, code));
  if (!row) throw new DomainError("NOT_FOUND", "This group link doesn't exist. Ask your friend for a new one.");
  return row;
}

const addsFor = (db: Db, code: string) =>
  db.select({ name: groupAdds.guestName, dish_id: groupAdds.dishId, dish: dishes.name, quantity: groupAdds.quantity }).from(groupAdds).innerJoin(dishes, eq(dishes.id, groupAdds.dishId)).where(eq(groupAdds.code, code)).orderBy(asc(groupAdds.id));

/**
 * Who each dish is for. Friends keep what they added, in the order they added it; the host has the
 * rest. If the host lowers a dish below what friends added, the latest friend adds are cut first.
 */
export function shares(items: Item[], adds: { name: string; dish_id: string; quantity: number }[], hostName: string): { lines: Line[]; people: Share[] } {
  const food = new Map<string, number>([[hostName, 0]]);
  const lines = items.map((i) => {
    let left = i.quantity;
    const by: Line["by"] = [];
    for (const a of adds.filter((x) => x.dish_id === i.dish_id)) {
      const q = Math.min(a.quantity, left);
      if (!q) break;
      left -= q;
      const same = by.find((b) => b.name === a.name);
      if (same) same.quantity += q;
      else by.push({ name: a.name, quantity: q });
      food.set(a.name, (food.get(a.name) ?? 0) + q * i.price);
    }
    food.set(hostName, food.get(hostName)! + left * i.price);
    return { dish_id: i.dish_id, by };
  });
  // Delivery split evenly between everyone with food on the bill; the host covers any rupee left over.
  const eating = [...food.entries()].filter(([, f]) => f > 0).map(([n]) => n);
  const each = eating.length && items.length ? Math.floor(DELIVERY_FEE / eating.length) : 0;
  const extra = items.length ? DELIVERY_FEE - each * eating.length : 0;
  const people = [...food.entries()].map(([name, f]) => {
    const delivery = f > 0 ? each + (name === hostName ? extra : 0) : 0;
    return { name, food: f, delivery, total: f + delivery };
  });
  return { lines, people };
}

/** The host's live group, with who added what and the split, or null when no link is live. */
export async function hostGroup(db: Db, host: User, now: Date = new Date()): Promise<({ code: string; expires_at: string } & ReturnType<typeof shares>) | null> {
  const [link] = await db.select().from(groupLinks).where(live(host.id, now));
  if (!link) return null;
  const cart = await viewCart(db, host, now);
  return { code: link.code, expires_at: link.expiresAt.toISOString(), ...shares(cart.items, await addsFor(db, link.code), "You") };
}

/** What a friend sees: the host's cart (or the placed order), the menu filtered by the host's diet and allergies, and the split. */
export async function groupView(db: Db, code: string, now: Date = new Date()): Promise<GroupView> {
  const { link, host } = await linkAndHost(db, code);
  const hostName = host.name?.split(" ")[0] || "Your friend";
  const adds = await addsFor(db, code);
  const added = adds.map(({ name, dish, quantity }) => ({ name, dish, quantity }));
  const cart = await viewCart(db, host, now);
  if (link.placedOrderId) {
    const order = await trackOrder(db, host, link.placedOrderId, now);
    return { host: hostName, expires_at: link.expiresAt.toISOString(), open: !link.placedOrderId && link.expiresAt > now, restaurant: { restaurant_id: order.restaurant_id, name: order.restaurant_name }, menu: [], cart, added, people: shares(order.items, adds, hostName).people, order };
  }
  const restaurantId = cart.items.length ? cart.restaurant_id : null;
  const menu = restaurantId ? await getMenu(db, host, restaurantId, now) : null;
  return {
    host: hostName,
    expires_at: link.expiresAt.toISOString(), open: !link.placedOrderId && link.expiresAt > now,
    restaurant: menu ? { restaurant_id: menu.restaurant.restaurant_id, name: menu.restaurant.name } : null,
    menu: menu?.dishes ?? [],
    cart,
    added,
    people: shares(cart.items, adds, hostName).people,
    order: null,
  };
}

/** A friend adds a dish to the host's cart. The host's safety rules apply, and only the host can place the order. */
export async function addAsGuest(db: Db, code: string, guestName: string, dishId: string, quantity: number, now: Date = new Date()): Promise<GroupView> {
  const { link, host } = await linkAndHost(db, code);
  if (link.placedOrderId) throw new DomainError("GROUP_EXPIRED", "This order has already been placed. Ask your friend to start a new group.");
  if (link.expiresAt <= now) throw new DomainError("GROUP_EXPIRED", "This group link has expired. Ask your friend for a new one.");
  const name = guestName.trim().replace(/\s+/g, " ");
  if (!name || name.length > 30) throw new DomainError("BAD_NAME", "Add your name (up to 30 characters) so your friend knows what's yours.");
  if (name.toLowerCase() === "you") throw new DomainError("BAD_NAME", "Use your own name, so your friend knows what's yours.");
  await addToCart(db, host, dishId, quantity, now);
  await db.insert(groupAdds).values({ code, guestName: name, dishId, quantity, at: now });
  return groupView(db, code, now);
}
