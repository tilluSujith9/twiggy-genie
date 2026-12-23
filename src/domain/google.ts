import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { users, type User } from "@/db/schema";
import { issueToken } from "./auth";
import { CITY_CENTRES } from "@/seed/cities";

export const GOOGLE_STATE_COOKIE = "twiggy_g_state";

export function googleConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID, clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/**
 * Signs in by a Google-verified email. An existing account keeps its profile and password.
 * A new one has no password ("!google", which bcrypt never matches) and a cautious starting
 * profile (vegetarian, Bengaluru); the caller sends it to set its real diet and allergies.
 */
export async function googleSignIn(db: Db, who: { email: string; name?: string }): Promise<{ user: User; token: string; created: boolean }> {
  const email = who.email.trim().toLowerCase();
  const [found] = await db.select().from(users).where(eq(users.email, email));
  if (found) return { user: found, token: await issueToken(db, found.id), created: false };
  const centre = CITY_CENTRES.bengaluru;
  const [user] = await db
    .insert(users)
    .values({ email, passwordHash: "!google", name: who.name?.slice(0, 100) ?? null, city: "bengaluru", lat: centre.lat, lng: centre.lng, diet: "veg", allergens: [] })
    .returning();
  return { user, token: await issueToken(db, user.id), created: true };
}

export const newState = () => randomBytes(24).toString("base64url");

/** Reads the id_token Google's token endpoint returned to us over TLS (so no signature check is needed). */
export function readIdToken(idToken: string, clientId: string): { email: string; name?: string } | null {
  try {
    const claims = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    const issuerOk = claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com";
    if (!issuerOk || claims.aud !== clientId || claims.email_verified !== true || typeof claims.email !== "string") return null;
    if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now()) return null;
    return { email: claims.email, name: typeof claims.name === "string" ? claims.name : undefined };
  } catch {
    return null;
  }
}
