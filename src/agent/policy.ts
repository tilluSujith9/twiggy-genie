import { fromHindi } from "@/domain/hindi";
// Code-level checks on the agent, independent of what the model decides.

const NEGATIVE = /\b(no|nope|not|don'?t|do not|nahi|nahin|mat|ruko|wait|but|cancel|change|swap|instead|remove|make it|hold on|stop|later)\b/;
const YES = /^(yes|yess+|yep|yeah|yup|ya|haan|han|ha|haa|ji|ji haan|sure|ok|okay|okk|confirm|confirmed|done|go ahead|place it|place the order|order it|please place|do it|kar do|theek hai|thik hai)\b/;

// After the yes itself, only these words may follow ("yes please", "haan, place it", "yes, I confirm
// the ₹2400 total"). Anything else ("yes, add a coke too", "ok I want biryani") is a new request.
const CONFIRM_WORDS = new Set(
  "yes yess yep yeah yup ya haan han ha haa ji sure ok okay okk confirm confirmed done go ahead place it the order please do kar de theek thik hai i total amount that's thats is fine good sounds great thanks thank you rs inr".split(" "),
);

/** True only for an unambiguous "yes" to the order preview: no question, no edits, no negation. */
export function isExplicitYes(text: string): boolean {
  const t = fromHindi(text).trim().toLowerCase().replace(/\s+/g, " ");
  if (!t || t.includes("?")) return false;
  if (NEGATIVE.test(t)) return false;
  if (!YES.test(t.replace(/^(yes|ok|okay|haan),?\s*/, "$1 ").trim())) return false;
  const words = t.replace(/₹?\d[\d,]*/g, " ").split(/[^a-z']+/).filter(Boolean);
  return words.every((w) => CONFIRM_WORDS.has(w));
}

type AnyPart = { type?: string; toolName?: string; state?: string; output?: unknown };
type AnyMessage = { role: string; content?: unknown; parts?: AnyPart[] };

/** Confirmation ids from previews the user has already been shown (results before their latest
 * message). place_order may only use one of these, so a preview made in the same turn as the yes,
 * which the user never saw, can't be placed. Reads both chat-UI and model message shapes. */
export function previewIdsBefore(messages: readonly AnyMessage[], latestTurnOnly = false): Set<string> {
  const roles = messages.map((m) => m.role);
  const lastUser = roles.lastIndexOf("user");
  const from = latestTurnOnly ? roles.lastIndexOf("user", lastUser - 1) + 1 : 0;
  const ids = new Set<string>();
  for (const m of messages.slice(from, Math.max(lastUser, 0))) {
    if (m.role === "user" || m.role === "system") continue;
    const parts = (m.parts ?? (Array.isArray(m.content) ? m.content : [])) as AnyPart[];
    for (const p of parts) {
      const name = p.toolName ?? (p.type?.startsWith("tool-") ? p.type.slice(5) : undefined);
      const done = p.type === "tool-result" || p.state === "output-available";
      if (name !== "preview_order" || !done) continue;
      // The result may be structured JSON or JSON stored as text (escaped quotes); match both.
      for (const match of JSON.stringify(p.output ?? null).matchAll(/\\*"confirmation_id\\*":\s*\\*"(cnf_[A-Za-z0-9_-]+)/g)) ids.add(match[1]);
    }
  }
  return ids;
}

type ExecutableTool = { execute?: (args: any, options: any) => unknown };

const refusal = (message: string) => ({ isError: true, content: [{ type: "text", text: JSON.stringify({ error: { code: "NEEDS_USER_YES", message } }) }] });

/** Wraps place_order so it only runs when the user's latest message is an explicit yes to a
 * preview they were actually shown. */
export function gatePlaceOrder<T extends Record<string, ExecutableTool>>(tools: T, lastUserText: string, shownPreviews?: Set<string>): T {
  const place = tools.place_order;
  if (!place?.execute) return tools;
  const execute = place.execute;
  return {
    ...tools,
    place_order: {
      ...place,
      execute: (args: any, options: unknown) => {
        if (!isExplicitYes(lastUserText)) return refusal("Show the preview and ask the user to confirm. place_order runs only after their next message is an explicit yes.");
        if (shownPreviews && !shownPreviews.has(args?.confirmation_id))
          return refusal("The user hasn't seen this preview. Show it and wait for their yes, then use the confirmation_id from the preview they saw.");
        if (args?.confirm_high_value && !/confirm|\d{4}|\d,\d{3}/i.test(lastUserText))
          return refusal("This order is above ₹2,000. Tell the user the total and ask them to confirm that amount; pass confirm_high_value only after they do.");
        return execute(args, options);
      },
    },
  };
}

export const MAX_STEPS = 10;

/** Per-step settings: the last allowed step must answer in text, so a turn never ends silently. */
export function stepSettings(stepNumber: number): { toolChoice?: "none" } {
  return stepNumber >= MAX_STEPS - 1 ? { toolChoice: "none" } : {};
}

const CONFIRM_TOOLS = ["view_cart", "place_order", "track_order"];

/** When the user says yes to the preview Genie just showed, Genie may only place that preview: it
 * can't re-run the request and change the cart (seen in evals: "yes" made the model add the dish a
 * second time), or make a new preview the user hasn't seen. A yes to anything else keeps every tool. */
export function toolsForTurn(lastUserText: string, previewJustShown: boolean): string[] | undefined {
  return previewJustShown && isExplicitYes(lastUserText) ? CONFIRM_TOOLS : undefined;
}
