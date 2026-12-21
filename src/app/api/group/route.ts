import { startGroup } from "@/domain/group";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

/** The host starts (or gets back) their shareable group link. */
export const POST = route(async ({ db, user }) => json(await startGroup(db, user!, now())));
