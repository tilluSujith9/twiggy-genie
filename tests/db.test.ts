import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { createTestDb } from "./helpers/db";

describe("database", () => {
  it("stores and reads back a user with their diet", async () => {
    const db = await createTestDb();
    const [created] = await db
      .insert(users)
      .values({ email: "a@b.c", passwordHash: "x", city: "bengaluru", lat: 12.97, lng: 77.59, diet: "veg", allergens: [], defaultBudget: 500 })
      .returning();
    const [row] = await db.select().from(users).where(eq(users.id, created.id));
    expect(row.diet).toBe("veg");
  });
});
