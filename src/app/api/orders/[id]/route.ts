import { trackOrder } from "@/domain/orders";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

export const GET = route(async ({ db, user, params }) => json({ order: await trackOrder(db, user!, params.id, now()) }));
