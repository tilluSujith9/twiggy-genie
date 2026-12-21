import { getMenu } from "@/domain/catalog";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

export const GET = route(async ({ db, user, params }) => json(await getMenu(db, user!, params.id, now())));
