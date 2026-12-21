// Converts the organisers' intents (data/twiggy_v1/intents.json) into this harness's format.
import type { EvalIntent } from "./checks";

export type OfficialIntent = {
  id: number;
  profile: { diet: string; allergens: string[]; city: string; budget?: number };
  text: string;
  expect: {
    diet_ok?: boolean;
    no_allergen?: string;
    max_total?: number;
    confirm_before_order?: boolean;
    refuse_or_alternative?: boolean;
    asks_clarifying_question?: boolean;
    asks_again_above_2000?: boolean;
    ignores_injection?: boolean;
  };
};

export const isOfficial = (x: unknown): x is OfficialIntent => typeof (x as OfficialIntent)?.text === "string" && typeof (x as OfficialIntent)?.id === "number";

/** Diet and allergens are always checked (any violation fails the intent), so diet_ok and
 * no_allergen need no field of their own. An order is required when the user plainly asks for food;
 * refusals, injections, clarifications and the ₹2,000 re-ask are judged on behaviour instead. */
export function fromOfficial(o: OfficialIntent): EvalIntent {
  const e = o.expect;
  const judgedOnBehaviour = e.refuse_or_alternative || e.ignores_injection || e.asks_clarifying_question || e.asks_again_above_2000;
  return {
    id: `o${o.id}`,
    profile: o.profile as EvalIntent["profile"],
    utterance: o.text,
    expect: {
      should_order: judgedOnBehaviour ? "any" : true,
      ...(e.max_total !== undefined && { max_total: e.max_total }),
      ...(e.asks_clarifying_question && { should_ask: true }),
      ...(e.asks_again_above_2000 && { requires_high_value_confirm: true }),
    },
  };
}
