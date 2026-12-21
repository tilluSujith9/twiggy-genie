// The only place that knows the source dataset's field names. When the real dataset arrives,
// adjust the alias lists below; nothing else changes.
import type { DishDiet } from "@/db/schema";
import { dishes, restaurants } from "@/db/schema";
import { normaliseCity } from "./cities";

export type NewRestaurant = typeof restaurants.$inferInsert;
export type NewDish = typeof dishes.$inferInsert;
type Raw = Record<string, unknown>;

export function normaliseAllergen(s: string): string {
  const a = s.trim().toLowerCase();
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
  return Math.max(0, Math.min(3, Math.round(num(v))));
}

function dishDiet(raw: Raw): DishDiet {
  const v = pick(raw, ["diet_type", "veg_type", "diet", "type", "veg", "is_veg", "veg_nonveg"]);
  if (typeof v === "boolean") return v ? "veg" : "nonveg";
  const s = String(v ?? "").trim().toLowerCase();
  if (/egg/.test(s)) return "egg";
  if (/non/.test(s) || s === "false" || s === "0") return "nonveg";
  return "veg";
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
    opensAt: String(pick(raw, ["opens_at", "open_time", "opening_time"]) ?? "00:00"),
    closesAt: String(pick(raw, ["closes_at", "close_time", "closing_time"]) ?? "23:59"),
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
