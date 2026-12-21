// The only place that knows the source dataset's field names. When the real dataset arrives,
// adjust the alias lists below; nothing else changes.
import type { DishDiet } from "@/db/schema";
import { dishes, restaurants } from "@/db/schema";
import { normaliseCity } from "./cities";

export type NewRestaurant = typeof restaurants.$inferInsert;
export type NewDish = typeof dishes.$inferInsert;
type Raw = Record<string, unknown>;

export function normaliseAllergen(s: string): string {
  // "Gluten (wheat)" -> gluten, "sesame seeds" -> sesame, "Peanuts" -> peanut
  const a = s.toLowerCase().replace(/_/g, " ").replace(/\(.*?\)/g, " ").replace(/\bseeds?\b/g, " ").replace(/\s+/g, " ").trim();
  if (a.endsWith("ss") || a.length <= 3) return a;
  return a.endsWith("s") ? a.slice(0, -1) : a;
}

function pick(raw: Raw, keys: string[]): unknown {
  for (const k of keys) if (raw[k] !== undefined && raw[k] !== null && raw[k] !== "") return raw[k];
  return undefined;
}

function list(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String).filter(Boolean);
  if (typeof v === "string") return v.split(/[|,;]/).map((s) => s.trim()).filter(Boolean);
  return [];
}

function bool(v: unknown): boolean {
  return v === true || v === 1 || (typeof v === "string" && /^(true|yes|y|1)$/i.test(v.trim()));
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

const SPICE_WORDS: Record<string, number> = { none: 0, mild: 1, low: 1, medium: 2, hot: 3, high: 3, spicy: 3, "extra hot": 3 };

function spice(v: unknown): number {
  if (typeof v === "string" && v.trim().toLowerCase() in SPICE_WORDS) return SPICE_WORDS[v.trim().toLowerCase()];
  return Math.max(0, Math.min(5, Math.round(num(v))));
}

const MEAT = /\b(chicken|mutton|lamb|goat|beef|pork|bacon|ham|keema|fish|prawns?|shrimps?|crab|lobster|squid|seafood|surmai|bombil|pomfret|meat)\b/i;
const EGG = /\b(eggs?|omelett?e|anda)\b/i;

/** Unknown or missing diet values count as non-veg, so a field we failed to read can never show a
 * meat dish to a vegetarian. Meat or egg in the dish name overrides a "veg" label. */
function dishDiet(raw: Raw): DishDiet {
  const v = pick(raw, ["diet_type", "veg_type", "diet", "food_type", "veg_nonveg", "veg", "is_veg", "is_vegetarian"]);
  const s = String(v ?? "").trim().toLowerCase();
  let diet: DishDiet;
  if (typeof v === "boolean") diet = v ? "veg" : "nonveg";
  else if (/non/.test(s) || s === "false" || s === "0" || s === "no") diet = "nonveg";
  else if (/egg/.test(s)) diet = "egg";
  else if (/veg/.test(s) || s === "true" || s === "1" || s === "yes" || s === "v") diet = "veg";
  else diet = "nonveg";
  const name = String(pick(raw, ["name", "dish_name"]) ?? "");
  if (MEAT.test(name)) return "nonveg";
  if (EGG.test(name) && diet === "veg") return "egg";
  return diet;
}

/** "11:00 AM", "11am", "23:30", "24:00" -> "HH:MM". Throws on anything else so bad hours fail at seed time. */
export function parseHours(v: unknown, fallback: string): string {
  if (v === undefined || v === null || v === "") return fallback;
  const m = String(v).trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/);
  if (!m) throw new Error(`Can't read restaurant hours "${v}"`);
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) {
    if (h < 1 || h > 12) throw new Error(`Can't read restaurant hours "${v}"`);
    h = (h % 12) + (m[3].startsWith("p") ? 12 : 0);
  }
  if (h === 24 && min === 0) h = 0;
  if (h > 23 || min > 59) throw new Error(`Can't read restaurant hours "${v}"`);
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Opening hours from separate fields, or one "10:00-23:00" range (the official dataset). */
function hours(raw: Raw): { opensAt: string; closesAt: string } {
  const range = pick(raw, ["open_hours", "hours", "opening_hours"]);
  if (typeof range === "string" && range.includes("-")) {
    const [o, c] = range.split("-").map((s) => s.trim());
    return { opensAt: parseHours(o, "00:00"), closesAt: parseHours(c, "23:59") };
  }
  return {
    opensAt: parseHours(pick(raw, ["opens_at", "open_time", "opening_time"]), "00:00"),
    closesAt: parseHours(pick(raw, ["closes_at", "close_time", "closing_time"]), "23:59"),
  };
}

export function mapRestaurant(raw: Raw): NewRestaurant {
  return {
    id: String(pick(raw, ["id", "restaurant_id"])),
    name: String(pick(raw, ["name", "restaurant_name"])),
    city: normaliseCity(String(pick(raw, ["city"]) ?? "")),
    area: (pick(raw, ["area", "locality", "neighbourhood"]) as string | undefined) ?? null,
    lat: num(pick(raw, ["lat", "latitude"])),
    lng: num(pick(raw, ["lng", "lon", "longitude"])),
    cuisines: list(pick(raw, ["cuisines", "cuisine"])),
    rating: num(pick(raw, ["rating"]), 0),
    ...hours(raw),
    isOpenFlag: pick(raw, ["is_open", "open"]) === undefined ? true : bool(pick(raw, ["is_open", "open"])),
    description: (pick(raw, ["description", "about"]) as string | undefined) ?? null,
  };
}

export function mapDish(raw: Raw): NewDish {
  return {
    id: String(pick(raw, ["id", "dish_id"])),
    restaurantId: String(pick(raw, ["restaurant_id", "restaurantId"])),
    name: String(pick(raw, ["name", "dish_name"])),
    cuisine: (pick(raw, ["cuisine"]) as string | undefined) ?? null,
    dietType: dishDiet(raw),
    jain: bool(pick(raw, ["jain", "jain_friendly", "is_jain"])),
    spice: spice(pick(raw, ["spice", "spice_level"])),
    allergens: list(pick(raw, ["allergens"])).map(normaliseAllergen),
    price: Math.round(num(pick(raw, ["price"]))),
    prepMinutes: Math.round(num(pick(raw, ["prep_minutes", "prep_time", "prep_time_minutes"]), 15)),
    rating: pick(raw, ["rating"]) === undefined ? null : num(pick(raw, ["rating"])),
    description: (pick(raw, ["description"]) as string | undefined) ?? null,
  };
}
