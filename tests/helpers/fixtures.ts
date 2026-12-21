import type { Db } from "@/db/client";
import type { User } from "@/db/schema";
import { createEvalUser, ProfileInput, userFromToken } from "@/domain/auth";
import { seed } from "@/seed/seed";
import { createTestDb } from "./db";

/** IST wall-clock time on 2026-12-21 as a Date. */
export const ist = (hhmm: string) => new Date(`2026-12-21T${hhmm}:00+05:30`);

export async function seededDb(): Promise<Db> {
  const db = await createTestDb();
  await seed(db, "data/sample");
  return db;
}

export async function makeUser(db: Db, profile: Partial<ProfileInput> = {}): Promise<User & { token: string }> {
  const { token } = await createEvalUser(db, ProfileInput.parse({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 1000, ...profile }));
  return { ...(await userFromToken(db, token))!, token };
}
