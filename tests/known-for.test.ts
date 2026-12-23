import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { dishes } from "@/db/schema";
import { SearchInput, searchRestaurants } from "@/domain/catalog";
import { checkDish } from "@/domain/guardrails";
import { SearchOutput } from "@/mcp/schemas";
import { makeUser, seededDb } from "./helpers/fixtures";

let db: Db;
beforeAll(async () => {
  db = await seededDb();
});

describe("search says what each restaurant is known for", () => {
  it("adds its two best-rated safe dishes beyond the ones that matched", async () => {
    const user = await makeUser(db, { diet: "veg", allergens: ["dairy"] });
    const all = await db.select().from(dishes);
    const hits = await searchRestaurants(db, user, SearchInput.parse({ query: "dosa" }));
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) {
      const matched = new Set(h.matching_dishes.map((d) => d.dish_id));
      const expected = all
        .filter((d) => d.restaurantId === h.restaurant_id && !matched.has(d.id) && checkDish(user, d).ok)
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
      expect(h.known_for.length).toBe(Math.min(2, new Set(expected.map((d) => d.name)).size));
      for (const k of h.known_for) {
        const d = all.find((x) => x.id === k.dish_id)!;
        expect(d.restaurantId).toBe(h.restaurant_id);
        expect(matched.has(k.dish_id)).toBe(false);
        expect(checkDish(user, d).ok).toBe(true);
      }
      if (h.known_for.length) expect(h.known_for[0].rating).toBe(expected[0].rating);
    }
    expect(SearchOutput.safeParse({ results: hits }).success).toBe(true);
  });
});
