import { ProfileInput, publicUser, updateProfile } from "@/domain/auth";
import { json, route } from "@/lib/http";

export const GET = route(async ({ user }) => json({ user: publicUser(user!) }));
export const PUT = route(async ({ db, req, user }) => json({ user: publicUser(await updateProfile(db, user!.id, ProfileInput.parse(await req.json()))) }));
