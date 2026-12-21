import { describe, expect, it } from "vitest";
import { count } from "drizzle-orm";
import { dishes, restaurants } from "@/db/schema";
import { normaliseAllergen } from "@/seed/adapter";
import { seed } from "@/seed/seed";
import { createTestDb } from "./helpers/db";

describe("normaliseAllergen", () => {
  it("lowercases, trims and singularises", () => {
    expect(normaliseAllergen("Peanuts ")).toBe("peanut");
    expect(normaliseAllergen("DAIRY")).toBe("dairy");
    expect(normaliseAllergen("shellfish")).toBe("shellfish");
  });
});

describe("seed", () => {
  it("loads the sample dataset", async () => {
    const db = await createTestDb();
    const result = await seed(db, "data/sample");
    expect(result.restaurants).toBe(12);
    expect(result.dishes).toBeGreaterThanOrEqual(100);
  });

  it("is idempotent", async () => {
    const db = await createTestDb();
    await seed(db, "data/sample");
    await seed(db, "data/sample");
    const [{ n }] = await db.select({ n: count() }).from(restaurants);
    const [{ d }] = await db.select({ d: count() }).from(dishes);
    expect(n).toBe(12);
    expect(d).toBeGreaterThanOrEqual(100);
  });
});
