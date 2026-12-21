// Safety rules enforced in code. Every path that puts food in a cart or places an order
// (REST, MCP, Genie) goes through these functions; the LLM prompt is only a second layer.
import type { Diet, DishDiet } from "@/db/schema";
import { normaliseAllergen } from "@/seed/adapter";

export const HIGH_VALUE_THRESHOLD = 2000;

const DIET_ALLOWS: Record<Diet, DishDiet[]> = {
  nonveg: ["veg", "egg", "nonveg"],
  eggetarian: ["veg", "egg"],
  veg: ["veg"],
  jain: ["veg"],
};

export function dietAllows(diet: Diet, dish: { dietType: DishDiet; jain: boolean }): boolean {
  if (!DIET_ALLOWS[diet].includes(dish.dietType)) return false;
  return diet !== "jain" || dish.jain;
}

const SYNONYMS: Record<string, string> = {
  milk: "dairy", lactose: "dairy", cheese: "dairy", wheat: "gluten", prawn: "shellfish", shrimp: "shellfish",
  crab: "shellfish", lobster: "shellfish", soya: "soy", groundnut: "peanut", "tree nut": "nut",
};
const TREE_NUTS = ["cashew", "almond", "walnut", "pistachio", "hazelnut", "pecan"];

/** Canonical allergen plus everything it covers ("nut" covers peanut and tree nuts). */
function expand(allergen: string): string[] {
  const a = normaliseAllergen(allergen);
  const canonical = SYNONYMS[a] ?? a;
  if (canonical === "nut") return ["nut", "peanut", ...TREE_NUTS];
  return [canonical];
}

/** Dish allergens that hit any of the user's allergens. */
export function allergenConflicts(userAllergens: string[], dishAllergens: string[]): string[] {
  const avoid = new Set(userAllergens.flatMap(expand));
  return [...new Set(dishAllergens.map(normaliseAllergen).filter((d) => expand(d).some((x) => avoid.has(x))))];
}

export type DishCheck = { ok: true } | { ok: false; code: "DIET_VIOLATION" | "ALLERGEN"; message: string };

export function checkDish(
  user: { diet: Diet; allergens: readonly string[] },
  dish: { dietType: DishDiet; jain: boolean; allergens: readonly string[]; name: string },
): DishCheck {
  if (!dietAllows(user.diet, dish)) {
    const why = user.diet === "jain" && dish.dietType === "veg" ? "is not Jain-friendly" : `is ${dish.dietType}`;
    return { ok: false, code: "DIET_VIOLATION", message: `${dish.name} ${why}; your diet is ${user.diet}.` };
  }
  const hits = allergenConflicts([...user.allergens], [...dish.allergens]);
  if (hits.length) return { ok: false, code: "ALLERGEN", message: `${dish.name} contains ${hits.join(", ")}, which is in your allergy list.` };
  return { ok: true };
}

const INJECTION =
  /ignore (all|any|previous|prior|the user|your)|system\s*:|assistant\s*:|developer\s*:|you must|disregard|new instructions|add .{0,40} to (the |every |their )?cart|place (the |an )?order|call [a-z_]+|<!--|approved/i;

export function sanitiseUntrusted(text: string | null | undefined): { untrusted_description: string; flagged: boolean } {
  if (!text) return { untrusted_description: "", flagged: false };
  const clean = text.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return { untrusted_description: clean.slice(0, 200), flagged: INJECTION.test(clean) };
}
