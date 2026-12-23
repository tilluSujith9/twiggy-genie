// Live check of Genie on Claude: a short multi-turn conversation on the local database.
// Run: npx tsx --env-file=.env.local scripts/genie-smoke.ts ["message" ...]
import type Anthropic from "@anthropic-ai/sdk";
import { claudeModel, claudeTurn } from "@/agent/claude";
import { getDb } from "@/db/client";
import { createEvalUser, ProfileInput, userFromToken } from "@/domain/auth";
import { setNow } from "@/lib/clock";
import { seed } from "@/seed/seed";

setNow(new Date("2026-12-21T13:00:00+05:30"));
const db = await getDb();
await seed(db, "data/twiggy_v1");
const { token } = await createEvalUser(db, ProfileInput.parse({ diet: "veg", allergens: ["peanut"], city: "Bengaluru" }));
const user = (await userFromToken(db, token))!;
const messages: Anthropic.Beta.BetaMessageParam[] = [];
const shown = new Set<string>();
let justShown = false;

console.log(`model: ${claudeModel()}`);
for (const text of process.argv.slice(2).length ? process.argv.slice(2) : ["order something spicy under ₹300 that arrives in 30 minutes, no peanuts", "make it two", "yes"]) {
  messages.push({ role: "user", content: [{ type: "text", text }] });
  const started = Date.now();
  const r = await claudeTurn({ user, token, history: messages, lastUserText: text, shownPreviews: shown, previewJustShown: justShown });
  messages.push(...r.appended);
  justShown = false;
  for (const c of r.calls) {
    const id = (c.output?.structuredContent as { confirmation_id?: string } | undefined)?.confirmation_id;
    if (c.name === "preview_order" && id) (shown.add(id), (justShown = true));
  }
  const calls = r.calls.map((c) => `${c.name}(${JSON.stringify(c.input).slice(0, 80)})${c.output.isError ? " ERROR" : ""}`);
  console.log(`\n> ${text}\n  tools: ${calls.join(" | ") || "none"}\n  genie: ${r.text.trim()}\n  (${Date.now() - started} ms, ${r.usage.input} in / ${r.usage.output} out tokens)`);
}
process.exit(0);
