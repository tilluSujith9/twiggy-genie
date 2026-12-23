import { redirect } from "next/navigation";
import { Chat } from "@/components/Chat";
import { activeOrder } from "@/components/orders";
import { getDb } from "@/db/client";
import { publicUser } from "@/domain/auth";
import { viewCart } from "@/domain/cart";
import { searchRestaurants, SearchInput } from "@/domain/catalog";
import { hostGroup } from "@/domain/group";
import { listOrders } from "@/domain/orders";
import { now } from "@/lib/clock";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Everything the chat shows first comes with the page, read next to the database, so nothing pops in later. */
export default async function GeniePage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await getDb();
  const t = now();
  const [cart, orders, group, places] = await Promise.all([
    viewCart(db, user, t),
    listOrders(db, user, 5, t),
    hostGroup(db, user, t),
    searchRestaurants(db, user, SearchInput.parse({ limit: 12 }), t),
  ]);
  return <Chat user={publicUser(user)} initial={JSON.parse(JSON.stringify({ cart, order: activeOrder(orders), group, places }))} />;
}
