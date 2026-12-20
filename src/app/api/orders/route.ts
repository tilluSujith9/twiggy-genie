import { PlaceOrderInput } from "@/domain/inputs";
import { listOrders, placeOrder } from "@/domain/orders";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

export const GET = route(async ({ db, user }) => json({ orders: await listOrders(db, user!, 10, now()) }));

export const POST = route(async ({ db, req, user }) => json({ order: await placeOrder(db, user!, PlaceOrderInput.parse(await req.json()), now()) }, 201));
