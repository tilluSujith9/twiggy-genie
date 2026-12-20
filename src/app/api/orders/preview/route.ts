import { previewOrder } from "@/domain/orders";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

export const POST = route(async ({ db, user }) => json(await previewOrder(db, user!, now())));
