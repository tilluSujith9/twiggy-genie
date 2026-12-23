import { cartConflicts } from "@/domain/orders";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

/** Dishes on the bill the profile no longer allows, so the page can offer to remove them. */
export const GET = route(async ({ db, user }) => json({ conflicts: await cartConflicts(db, user!, now()) }));
