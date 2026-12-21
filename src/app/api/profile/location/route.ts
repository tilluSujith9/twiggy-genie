import { publicUser, updateLocation } from "@/domain/auth";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

/** Change only the delivery city and address (from the header). */
export const PATCH = route(async ({ db, req, user }) => json({ user: publicUser(await updateLocation(db, user!.id, await req.json(), now())) }));
