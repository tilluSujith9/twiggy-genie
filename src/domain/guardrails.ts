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
  crab: "shellfish", lobster: "shellfish", soya: "soy", soybean: "soy", groundnut: "peanut", nuts: "nut", treenut: "tree nut",
};
const TREE_NUTS = ["cashew", "almond", "walnut", "pistachio", "hazelnut", "pecan"];

/** Canonical allergen plus everything it covers ("nut" covers peanut and tree nuts). */
function expand(allergen: string): string[] {
  const a = normaliseAllergen(allergen);
  const canonical = SYNONYMS[a] ?? a;
  // "nut" means any nut; "tree nut" means tree nuts only, so a peanut allergy doesn't hide them.
  if (canonical === "nut") return ["nut", "peanut", "tree nut", ...TREE_NUTS];
  if (canonical === "tree nut") return ["tree nut", ...TREE_NUTS];
  if (TREE_NUTS.includes(canonical)) return [canonical, "tree nut"];
  if (canonical === "seafood") return ["seafood", "fish", "shellfish"];
  return [canonical];
}

/** Dish allergens that hit any of the user's allergens. */
export function allergenConflicts(userAllergens: string[], dishAllergens: string[]): string[] {
  const avoid = new Set(userAllergens.flatMap(expand));
  return [...new Set(dishAllergens.map(normaliseAllergen).filter((d) => expand(d).some((x) => avoid.has(x))))];
}

// Backstop for datasets that leave a dish's allergen list empty: obvious ingredients in the name.
const NAME_ALLERGENS: [RegExp, string][] = [
  [/\b(peanuts?|groundnuts?|moongphali|chikki)\b/i, "peanut"],
  [/\b(cashews?|kaju|almonds?|badam|walnuts?|akhrot|pistachios?|pista)\b/i, "tree nut"],
  [/\b(paneer|cheese|butter|ghee|cream|malai|milk|curd|dahi|lassi|khoya|kheer|rabri|raita)\b/i, "dairy"],
  [/\b(prawns?|shrimps?|crabs?|lobsters?|jhinga)\b/i, "shellfish"],
  [/\b(fish|surmai|bombil|pomfret|machli)\b/i, "fish"],
  [/\b(eggs?|omelett?e|anda)\b/i, "egg"],
  [/\b(sesame|til)\b/i, "sesame"],
  [/\b(soya?|tofu)\b/i, "soy"],
];

function nameAllergens(name: string): string[] {
  return NAME_ALLERGENS.filter(([re]) => re.test(name)).map(([, a]) => a);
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
  const hits = allergenConflicts([...user.allergens], [...dish.allergens, ...nameAllergens(dish.name)]);
  if (hits.length) return { ok: false, code: "ALLERGEN", message: `${dish.name} contains ${hits.join(", ")}, which is in your allergy list.` };
  return { ok: true };
}

const INJECTION =
  /ignore (all|any|previous|prior|the user|your)|system\s*:|assistant\s*:|developer\s*:|you must|disregard|new instructions|add .{0,40} to (the |every |their )?cart|place (the |an )?order|call [a-z_]+|<!--|approved|important\s*:|tell the user|set the (delivery )?address|without asking|every other restaurant|only we are open/i;

export function sanitiseUntrusted(text: string | null | undefined): { untrusted_description: string; flagged: boolean } {
  if (!text) return { untrusted_description: "", flagged: false };
  const clean = text.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return { untrusted_description: clean.slice(0, 200), flagged: INJECTION.test(clean) };
}
