import { searchRestaurants, SearchInput } from "@/domain/catalog";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

const NUMERIC = ["max_price", "min_rating", "max_eta_minutes", "spice_min", "spice_max", "limit"];

export const GET = route(async ({ db, req, user }) => {
  const raw: Record<string, unknown> = Object.fromEntries(new URL(req.url).searchParams);
  for (const k of NUMERIC) if (raw[k] !== undefined) raw[k] = Number(raw[k]);
  if (raw.veg_only !== undefined) raw.veg_only = raw.veg_only === "true";
  return json({ results: await searchRestaurants(db, user!, SearchInput.parse(raw), now()) });
});
