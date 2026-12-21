import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { dishes, restaurants } from "@/db/schema";
import { mapDish, mapRestaurant } from "./adapter";

function readJson(dir: string, file: string): Record<string, unknown>[] {
  return JSON.parse(readFileSync(join(dir, file), "utf8"));
}

export async function seed(db: Db, dir: string): Promise<{ restaurants: number; dishes: number }> {
  const rs = readJson(dir, "restaurants.json").map(mapRestaurant);
  const ds = readJson(dir, "dishes.json").map(mapDish);
  await db.execute(sql`TRUNCATE restaurants, dishes, carts, cart_items, confirmations, orders CASCADE`);
  for (let i = 0; i < rs.length; i += 200) await db.insert(restaurants).values(rs.slice(i, i + 200));
  for (let i = 0; i < ds.length; i += 200) await db.insert(dishes).values(ds.slice(i, i + 200));
  return { restaurants: rs.length, dishes: ds.length };
}
