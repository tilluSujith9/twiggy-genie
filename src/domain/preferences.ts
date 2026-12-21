import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { dishes, orders, restaurants, type User } from "@/db/schema";
import { checkDish } from "./guardrails";
import { statusAt } from "./lifecycle";

export type UsualOrder = { restaurant_id: string; restaurant_name: string; times: number; items: { dish_id: string; name: string; quantity: number }[] };

/** The user's "usual": the restaurant with the most delivered orders (at least two), with the
 * dishes from the latest of those orders that the user can still eat. */
export async function usualOrder(db: Db, user: User, now: Date = new Date()): Promise<UsualOrder | null> {
  const delivered = (await db.select().from(orders).where(eq(orders.userId, user.id))).filter((o) => statusAt(o, now) === "DELIVERED");
  const byRestaurant = new Map<string, typeof delivered>();
  for (const o of delivered) byRestaurant.set(o.restaurantId, [...(byRestaurant.get(o.restaurantId) ?? []), o]);
  const [restaurantId, list] = [...byRestaurant.entries()].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  if (!restaurantId || list.length < 2) return null;

  const latest = list.sort((a, b) => b.placedAt.getTime() - a.placedAt.getTime())[0];
  const facts = await db.select().from(dishes).where(inArray(dishes.id, latest.items.map((i) => i.dish_id)));
  const items = latest.items
    .filter((i) => {
      const d = facts.find((f) => f.id === i.dish_id);
      return d && checkDish(user, d).ok;
    })
    .map(({ dish_id, name, quantity }) => ({ dish_id, name, quantity }));
  if (!items.length) return null;
  const [r] = await db.select({ name: restaurants.name }).from(restaurants).where(eq(restaurants.id, restaurantId));
  return { restaurant_id: restaurantId, restaurant_name: r.name, times: list.length, items };
}

export function usualContext(u: UsualOrder | null): string {
  if (!u) return "";
  const items = u.items.map((i) => `${i.quantity} x ${i.name} (${i.dish_id})`).join(", ");
  return `- Usual order (${u.times} past orders): ${items} from ${u.restaurant_name}. If the user says "my usual", "same as last time" or seems undecided, offer it ("your usual from ${u.restaurant_name}?").\n`;
}
