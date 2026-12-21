import { hostGroup, startGroup } from "@/domain/group";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

/** The host's live group: who added what and the split (null when no link is live). */
export const GET = route(async ({ db, user }) => json({ group: await hostGroup(db, user!, now()) }));

/** The host starts (or gets back) their shareable group link. */
export const POST = route(async ({ db, user }) => json(await startGroup(db, user!, now())));
