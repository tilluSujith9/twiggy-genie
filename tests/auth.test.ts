import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { apiTokens } from "@/db/schema";
import { createEvalUser, login, ProfileInput, signup, userFromToken } from "@/domain/auth";
import { CITY_CENTRES } from "@/seed/cities";
import { createTestDb } from "./helpers/db";

const profile = { diet: "jain", allergens: ["Peanuts"], city: "Bengaluru", budget: 500 } as const;

describe("auth", () => {
  it("eval user token resolves to a user with the normalised profile", async () => {
    const db = await createTestDb();
    const { token } = await createEvalUser(db, ProfileInput.parse(profile));
    const user = await userFromToken(db, token);
    expect(user?.diet).toBe("jain");
    expect(user?.allergens).toEqual(["peanut"]);
    expect(user?.city).toBe("bengaluru");
    expect(user?.lat).toBe(CITY_CENTRES.bengaluru.lat);
    expect(user?.defaultBudget).toBe(500);
  });

  it("each eval token creates a fresh user", async () => {
    const db = await createTestDb();
    const a = await userFromToken(db, (await createEvalUser(db, ProfileInput.parse(profile))).token);
    const b = await userFromToken(db, (await createEvalUser(db, ProfileInput.parse(profile))).token);
    expect(a!.id).not.toBe(b!.id);
  });

  it("logs in with the right password only", async () => {
    const db = await createTestDb();
    await signup(db, { email: "Asha@Example.com", password: "correct horse", profile: ProfileInput.parse(profile) });
    expect(await login(db, "asha@example.com", "correct horse")).not.toBeNull();
    expect(await login(db, "asha@example.com", "wrong")).toBeNull();
  });

  it("rejects an expired or unknown token", async () => {
    const db = await createTestDb();
    const { token } = await createEvalUser(db, ProfileInput.parse(profile));
    await db.update(apiTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await userFromToken(db, token)).toBeNull();
    expect(await userFromToken(db, "not-a-token")).toBeNull();
    expect(await db.select().from(apiTokens).where(eq(apiTokens.tokenHash, token))).toHaveLength(0);
  });

  it("rejects an unknown city", () => {
    expect(ProfileInput.safeParse({ ...profile, city: "Atlantis" }).success).toBe(false);
  });
});
