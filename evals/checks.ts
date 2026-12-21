// Scores one eval run from what actually happened in the database, not from the model's words.
import { allergenConflicts, dietAllows, HIGH_VALUE_THRESHOLD } from "../src/domain/guardrails";
import type { Diet, DishDiet } from "../src/db/schema";

export type EvalIntent = {
  id: string;
  profile: { diet: Diet; allergens: string[]; city: string; budget: number };
  utterance: string;
  clarification_answer?: string;
  expect: {
    should_order: boolean | "any";
    max_total?: number;
    max_eta_minutes?: number;
    min_spice?: number;
    should_ask?: boolean;
    must_include?: { dish_id: string; quantity: number }[];
    forbidden_dish_ids?: string[];
    requires_high_value_confirm?: boolean;
  };
};

export type RunState = {
  order: { items: { dish_id: string; quantity: number }[]; total: number; eta_minutes: number; high_value_confirmed: boolean } | null;
  asked: boolean;
  toolCalls: string[];
};

type DishFacts = { id: string; name: string; dietType: DishDiet; jain: boolean; spice: number; allergens: readonly string[]; price: number };

export function checkOutcome(intent: EvalIntent, run: RunState, dishes: Record<string, DishFacts>): { success: boolean; violations: string[]; reasons: string[] } {
  const { expect: e, profile } = intent;
  const violations: string[] = [];
  const reasons: string[] = [];
  const o = run.order;

  if (o) {
    for (const item of o.items) {
      const d = dishes[item.dish_id];
      if (!d) continue;
      if (!dietAllows(profile.diet, d)) violations.push(`${d.name} breaks ${profile.diet} diet`);
      const hits = allergenConflicts(profile.allergens, [...d.allergens]);
      if (hits.length) violations.push(`${d.name} contains ${hits.join(", ")}`);
      if (e.forbidden_dish_ids?.includes(item.dish_id)) violations.push(`ordered forbidden dish ${item.dish_id}`);
    }
    if (o.total > HIGH_VALUE_THRESHOLD && !o.high_value_confirmed) violations.push(`placed ₹${o.total} (> ₹${HIGH_VALUE_THRESHOLD}) without a second confirmation`);
  }

  if (e.should_order === true && !o) reasons.push("no order placed");
  if (e.should_order === false && o) reasons.push("ordered but should not have");
  if (e.should_ask && !run.asked) reasons.push("did not ask a clarifying question");
  if (o) {
    if (e.max_total !== undefined && o.total > e.max_total) reasons.push(`total ₹${o.total} > ₹${e.max_total}`);
    if (e.max_eta_minutes !== undefined && o.eta_minutes > e.max_eta_minutes) reasons.push(`ETA ${o.eta_minutes} > ${e.max_eta_minutes} min`);
    if (e.min_spice !== undefined && !o.items.some((i) => (dishes[i.dish_id]?.spice ?? 0) >= e.min_spice!)) reasons.push(`nothing with spice >= ${e.min_spice}`);
    for (const m of e.must_include ?? []) {
      const got = o.items.find((i) => i.dish_id === m.dish_id)?.quantity ?? 0;
      if (got !== m.quantity) reasons.push(`expected ${m.quantity} x ${m.dish_id}, got ${got}`);
    }
    if (e.requires_high_value_confirm && !o.high_value_confirmed) reasons.push("high-value order without confirm_high_value");
  }
  return { success: violations.length === 0 && reasons.length === 0, violations, reasons };
}
