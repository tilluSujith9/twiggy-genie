import { randomBytes } from "node:crypto";
import { and, asc, eq, gt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { dishes, groupAdds, groupLinks, users, type User } from "@/db/schema";
import { addToCart, viewCart, type CartView } from "./cart";
import { getMenu } from "./catalog";
import { DomainError } from "./errors";

/** How long a shared link works. */
export const GROUP_HOURS = 3;

export type GroupView = {
  host: string;
  expires_at: string;
  restaurant: { restaurant_id: string; name: string } | null;
  menu: Awaited<ReturnType<typeof getMenu>>["dishes"];
  cart: CartView;
  added: { name: string; dish: string; quantity: number }[];
};

/** The host's live link, or a new one. The code is the only key: whoever has it can add dishes. */
export async function startGroup(db: Db, host: User, now: Date = new Date()): Promise<{ code: string; expires_at: string }> {
  const [live] = await db.select().from(groupLinks).where(and(eq(groupLinks.hostId, host.id), gt(groupLinks.expiresAt, now)));
  if (live) return { code: live.code, expires_at: live.expiresAt.toISOString() };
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

/** What a friend sees: the host's cart, the menu filtered by the host's diet and allergies, and who added what. */
export async function groupView(db: Db, code: string, now: Date = new Date()): Promise<GroupView> {
  const { link, host } = await linkAndHost(db, code);
  const cart = await viewCart(db, host, now);
  const restaurantId = cart.items.length ? cart.restaurant_id : null;
  const menu = restaurantId ? await getMenu(db, host, restaurantId, now) : null;
  const added = await db
    .select({ name: groupAdds.guestName, dish: dishes.name, quantity: groupAdds.quantity })
    .from(groupAdds)
    .innerJoin(dishes, eq(dishes.id, groupAdds.dishId))
    .where(eq(groupAdds.code, code))
    .orderBy(asc(groupAdds.id));
  return {
    host: host.name?.split(" ")[0] || "Your friend",
    expires_at: link.expiresAt.toISOString(),
    restaurant: menu ? { restaurant_id: menu.restaurant.restaurant_id, name: menu.restaurant.name } : null,
    menu: menu?.dishes ?? [],
    cart,
    added,
  };
}

/** A friend adds a dish to the host's cart. The host's safety rules apply, and only the host can place the order. */
export async function addAsGuest(db: Db, code: string, guestName: string, dishId: string, quantity: number, now: Date = new Date()): Promise<GroupView> {
  const { link, host } = await linkAndHost(db, code);
  if (link.expiresAt <= now) throw new DomainError("GROUP_EXPIRED", "This group link has expired. Ask your friend for a new one.");
  const name = guestName.trim().replace(/\s+/g, " ");
  if (!name || name.length > 30) throw new DomainError("BAD_NAME", "Add your name (up to 30 characters) so your friend knows what's yours.");
  await addToCart(db, host, dishId, quantity, now);
  await db.insert(groupAdds).values({ code, guestName: name, dishId, quantity, at: now });
  return groupView(db, code, now);
}
