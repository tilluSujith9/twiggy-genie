import { cancelOrder } from "@/domain/orders";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

export const POST = route(async ({ db, user, params }) => json({ order: await cancelOrder(db, user!, params.id, now()) }));
