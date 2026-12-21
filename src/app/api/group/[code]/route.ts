import { z } from "zod";
import { addAsGuest, groupView } from "@/domain/group";
import { MAX_QUANTITY } from "@/domain/cart";
import { HttpError, json, route } from "@/lib/http";
import { now } from "@/lib/clock";
import { allow } from "@/lib/rate-limit";

const GuestAdd = z.object({
  name: z.string().max(60),
  dish_id: z.string().max(40),
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
});

// Friends need no account: the code in the link is the key, so reads and adds are public.
export const GET = route(async ({ db, params }) => json(await groupView(db, params.code, now())), { auth: false });

export const POST = route(
  async ({ db, req, params }) => {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (!allow(`group:${params.code}:${ip}`, 30, 60_000)) throw new HttpError(429, "RATE_LIMITED", "That's a lot of adds. Wait a minute and try again.");
    const { name, dish_id, quantity } = GuestAdd.parse(await req.json());
    return json(await addAsGuest(db, params.code, name, dish_id, quantity, now()));
  },
  { auth: false },
);
