import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { dishes, restaurants, type Dish, type Restaurant, type User } from "@/db/schema";
import { DomainError } from "./errors";
import { etaMinutes, haversineKm } from "./geo";
import { checkDish, sanitiseUntrusted } from "./guardrails";
import { restaurantOpen } from "./hours";
import { fromHindi } from "./hindi";
import { expandTerms } from "./synonyms";
import { onePerName } from "./dedupe";
export { onePerName };

export const SearchInput = z.object({
  query: z.string().max(100).optional().describe("Free text matched against dish, cuisine and restaurant names"),
  cuisine: z.string().max(50).optional(),
  veg_only: z.boolean().optional(),
  max_price: z.number().int().positive().optional().describe("Max price per dish in rupees. A user's \"under ₹X\" is the total they pay, which includes ₹30 delivery: pass X - 30 for one dish (and divide by the quantity for several)."),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta_minutes: z.number().int().positive().optional(),
  spice_min: z.number().int().min(0).max(5).optional().describe("0 none, 1 mild, 2 medium, 3 spicy, 4 hot, 5 very hot. \"Spicy\" usually means spice_min 3."),
  spice_max: z.number().int().min(0).max(5).optional().describe("Same 0-5 scale. \"Not too spicy\" usually means spice_max 2."),
  limit: z.number().int().min(1).max(20).default(10),
});
export type SearchInput = z.infer<typeof SearchInput>;

export type DishView = {
  dish_id: string;
  name: string;
  price: number;
  diet_type: Dish["dietType"];
  jain: boolean;
  spice: number;
  allergens: string[];
  prep_minutes: number;
  eta_minutes: number;
  rating: number | null;
  untrusted_description: string;
};

export type RestaurantView = {
  restaurant_id: string;
  name: string;
  cuisines: string[];
  rating: number;
  area: string | null;
  is_open: boolean;
  hours: string;
  distance_km: number;
  eta_minutes: number;
  untrusted_description: string;
  description_flagged: boolean;
};

/** known_for: the restaurant's two best-rated dishes that are safe for the user, beyond the matches. */
export type RestaurantHit = RestaurantView & { matching_dishes: DishView[]; known_for: DishView[] };

export function dishView(d: Dish, distanceKm: number): DishView {
  return {
    dish_id: d.id,
    name: d.name,
    price: d.price,
    diet_type: d.dietType,
    jain: d.jain,
    spice: d.spice,
    allergens: d.allergens,
    prep_minutes: d.prepMinutes,
    eta_minutes: etaMinutes(d.prepMinutes, distanceKm),
    rating: d.rating,
    untrusted_description: sanitiseUntrusted(d.description).untrusted_description,
  };
}

export function restaurantView(r: Restaurant, user: Pick<User, "lat" | "lng">, prepMinutes: number, now: Date): RestaurantView {
  const distance = haversineKm(user, r);
  const desc = sanitiseUntrusted(r.description);
  return {
    restaurant_id: r.id,
    name: r.name,
    cuisines: r.cuisines,
    rating: r.rating,
    area: r.area,
    is_open: restaurantOpen(r, now),
    hours: `${r.opensAt}-${r.closesAt} IST`,
    distance_km: Math.round(distance * 10) / 10,
    eta_minutes: etaMinutes(prepMinutes, distance),
    untrusted_description: desc.untrusted_description,
    description_flagged: desc.flagged,
  };
}

const STOP = new Set(["the", "and", "with", "from", "for", "some", "something", "food", "order", "want", "please", "get", "me"]);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));
const matchesAny = (haystack: string, needles: string[]) => {
  const h = haystack.toLowerCase();
  return needles.some((n) => h.includes(n));
};

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** "order from Spice House 7" or "spice house" names Spice House 7; "biryani" alone names nothing. */
function namesRestaurant(query: string, name: string): boolean {
  const q = norm(query);
  const core = norm(name.replace(/\s*\d+$/, ""));
  return q.includes(norm(name)) || (core.trim().split(" ").length >= 2 && q.includes(core));
}

export async function searchRestaurants(db: Db, user: User, input: SearchInput, now: Date = new Date()): Promise<RestaurantHit[]> {
  const rs = await db.select().from(restaurants).where(eq(restaurants.city, user.city));
  if (!rs.length) return [];
  const ds = await db.select().from(dishes).where(inArray(dishes.restaurantId, rs.map((r) => r.id)));
  const query = input.query ? fromHindi(input.query) : "";
  const q = query ? expandTerms(words(query), query) : [];
  const cuisine = input.cuisine?.toLowerCase();

  const hits: RestaurantHit[] = [];
  for (const r of rs) {
    if (input.min_rating !== undefined && r.rating < input.min_rating) continue;
    const distance = haversineKm(user, r);
    // The whole restaurant counts only when the query names it, or names its cuisine. Names in the
    // data are arbitrary ("Biryani Express 31" serves desserts), so a dish word must match dishes.
    const restaurantMatchesQuery = q.length > 0 && (namesRestaurant(input.query!, r.name) || matchesAny(r.cuisines.join(" "), q));
    const restaurantMatchesCuisine = !cuisine || r.cuisines.some((c) => c.toLowerCase().includes(cuisine));
    const candidates = ds.filter((d) => {
      if (d.restaurantId !== r.id) return false;
      if (!checkDish(user, d).ok) return false;
      if (input.veg_only && d.dietType !== "veg") return false;
      if (input.max_price !== undefined && d.price > input.max_price) return false;
      if (input.spice_min !== undefined && d.spice < input.spice_min) return false;
      if (input.spice_max !== undefined && d.spice > input.spice_max) return false;
      if (input.max_eta_minutes !== undefined && etaMinutes(d.prepMinutes, distance) > input.max_eta_minutes) return false;
      if (!restaurantMatchesCuisine && !(d.cuisine ?? "").toLowerCase().includes(cuisine!)) return false;
      if (q.length && !restaurantMatchesQuery && !matchesAny(`${d.name} ${d.cuisine ?? ""}`, q)) return false;
      return true;
    });
    if (!candidates.length) continue;
    candidates.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    const minPrep = Math.min(...candidates.map((d) => d.prepMinutes));
    const matching = onePerName(candidates).slice(0, 5);
    const shown = new Set(matching.map((d) => d.name.toLowerCase()));
    const best = ds
      .filter((d) => d.restaurantId === r.id && !shown.has(d.name.toLowerCase()) && checkDish(user, d).ok)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    hits.push({ ...restaurantView(r, user, minPrep, now), matching_dishes: matching.map((d) => dishView(d, distance)), known_for: onePerName(best).slice(0, 2).map((d) => dishView(d, distance)) });
  }
  hits.sort((a, b) => Number(b.is_open) - Number(a.is_open) || b.rating - a.rating || a.eta_minutes - b.eta_minutes);
  return hits.slice(0, input.limit);
}

export async function getMenu(db: Db, user: User, restaurantId: string, now: Date = new Date()): Promise<{ restaurant: RestaurantView; dishes: DishView[]; hidden_count: number }> {
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, restaurantId));
  if (!r || r.city !== user.city) throw new DomainError("NOT_FOUND", `No restaurant with id ${restaurantId} delivers to ${user.city}.`);
  const all = await db.select().from(dishes).where(eq(dishes.restaurantId, r.id));
  const safe = all.filter((d) => checkDish(user, d).ok);
  const distance = haversineKm(user, r);
  const minPrep = safe.length ? Math.min(...safe.map((d) => d.prepMinutes)) : 0;
  return { restaurant: restaurantView(r, user, minPrep, now), dishes: onePerName(safe).map((d) => dishView(d, distance)), hidden_count: all.length - safe.length };
}
