import { createEvalUser, ProfileInput } from "@/domain/auth";
import { json, route } from "@/lib/http";

export const POST = route(async ({ db, req }) => json(await createEvalUser(db, ProfileInput.parse(await req.json()))), { auth: false });
