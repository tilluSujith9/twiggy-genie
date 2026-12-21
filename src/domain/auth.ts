import { createHash, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { apiTokens, users, type User } from "@/db/schema";
import { normaliseAllergen } from "@/seed/adapter";
import { CITY_CENTRES, normaliseCity } from "@/seed/cities";

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const ProfileInput = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
  city: z.string().refine((c) => normaliseCity(c) in CITY_CENTRES, "Unknown city"),
  budget: z.number().int().positive().max(100000),
  address: z.string().max(300).optional(),
  name: z.string().max(100).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export type ProfileInput = z.infer<typeof ProfileInput>;

function profileColumns(p: ProfileInput) {
  const city = normaliseCity(p.city);
  const centre = CITY_CENTRES[city];
  return {
    diet: p.diet,
    allergens: [...new Set(p.allergens.map(normaliseAllergen).filter(Boolean))],
    city,
    lat: p.lat ?? centre.lat,
    lng: p.lng ?? centre.lng,
    defaultBudget: p.budget,
    address: p.address ?? null,
    name: p.name ?? null,
  };
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function issueToken(db: Db, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(apiTokens).values({ tokenHash: sha256(token), userId, expiresAt: new Date(Date.now() + TOKEN_TTL_MS) });
  return token;
}

export async function userFromToken(db: Db, token: string): Promise<User | null> {
  if (!token) return null;
  const rows = await db
    .select({ user: users })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .where(and(eq(apiTokens.tokenHash, sha256(token)), gt(apiTokens.expiresAt, new Date())));
  return rows[0]?.user ?? null;
}

export async function signup(db: Db, input: { email: string; password: string; profile: ProfileInput }): Promise<{ user: User; token: string }> {
  const [user] = await db
    .insert(users)
    .values({ email: input.email.trim().toLowerCase(), passwordHash: await bcrypt.hash(input.password, 10), ...profileColumns(input.profile) })
    .returning();
  return { user, token: await issueToken(db, user.id) };
}

export async function login(db: Db, email: string, password: string): Promise<{ user: User; token: string } | null> {
  const [user] = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase()));
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return null;
  return { user, token: await issueToken(db, user.id) };
}

export async function updateProfile(db: Db, userId: string, profile: ProfileInput): Promise<User> {
  const [user] = await db.update(users).set(profileColumns(profile)).where(eq(users.id, userId)).returning();
  return user;
}

export async function createEvalUser(db: Db, profile: ProfileInput): Promise<{ token: string }> {
  const { token } = await signup(db, { email: `eval-${randomUUID()}@twiggy.test`, password: randomBytes(16).toString("hex"), profile });
  return { token };
}

export function publicUser(u: User) {
  return { id: u.id, email: u.email, name: u.name, address: u.address, city: u.city, diet: u.diet, allergens: u.allergens, budget: u.defaultBudget };
}
