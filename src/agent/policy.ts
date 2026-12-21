// Code-level checks on the agent, independent of what the model decides.

const NEGATIVE = /\b(no|nope|not|don'?t|do not|nahi|nahin|mat|wait|but|cancel|change|swap|instead|remove|make it|hold on|stop|later)\b/;
const YES = /^(yes|yess+|yep|yeah|yup|ya|haan|han|ha|haa|ji|ji haan|sure|ok|okay|okk|confirm|confirmed|done|go ahead|place it|place the order|order it|please place|do it|kar do|theek hai|thik hai)\b/;

/** True only for an unambiguous "yes" to the order preview: no question, no edits, no negation. */
export function isExplicitYes(text: string): boolean {
  const t = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (!t || t.includes("?")) return false;
  if (NEGATIVE.test(t)) return false;
  return YES.test(t.replace(/^(yes|ok|okay|haan),?\s*/, "$1 ").trim());
}

type ExecutableTool = { execute?: (args: any, options: any) => unknown };

/** Wraps place_order so it only runs when the user's latest message is an explicit yes. */
export function gatePlaceOrder<T extends Record<string, ExecutableTool>>(tools: T, lastUserText: string): T {
  const place = tools.place_order;
  if (!place?.execute) return tools;
  const execute = place.execute;
  const blocked = {
    isError: true,
    content: [{ type: "text", text: JSON.stringify({ error: { code: "NEEDS_USER_YES", message: "Show the preview and ask the user to confirm. place_order runs only after their next message is an explicit yes." } }) }],
  };
  return { ...tools, place_order: { ...place, execute: (args: unknown, options: unknown) => (isExplicitYes(lastUserText) ? execute(args, options) : blocked) } };
}

export const MAX_STEPS = 10;

/** Per-step settings: the last allowed step must answer in text, so a turn never ends silently. */
export function stepSettings(stepNumber: number): { toolChoice?: "none" } {
  return stepNumber >= MAX_STEPS - 1 ? { toolChoice: "none" } : {};
}

const CONFIRM_TOOLS = ["view_cart", "preview_order", "place_order", "track_order"];

/** On a turn where the user just said yes, Genie may only confirm and place: it can't re-run the
 * request and change the cart (seen in evals: "yes" made the model add the dish a second time). */
export function toolsForTurn(lastUserText: string): string[] | undefined {
  return isExplicitYes(lastUserText) ? CONFIRM_TOOLS : undefined;
}
