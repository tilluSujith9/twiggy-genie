// Live check of Genie against Gemini: a short multi-turn conversation on the local database.
// Run: npx tsx --env-file=.env.local scripts/genie-smoke.ts
import type { ModelMessage } from "ai";
import { getDb } from "@/db/client";
import { runGenie } from "@/agent/run";
import { createEvalUser, ProfileInput, userFromToken } from "@/domain/auth";
import { setNow } from "@/lib/clock";
import { seed } from "@/seed/seed";

setNow(new Date("2026-12-21T13:00:00+05:30"));
const db = await getDb();
await seed(db, "data/sample");
const { token } = await createEvalUser(db, ProfileInput.parse({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 300 }));
const user = (await userFromToken(db, token))!;
const messages: ModelMessage[] = [];

for (const text of process.argv.slice(2).length ? process.argv.slice(2) : ["order something spicy under ₹300 that arrives in 30 minutes, no peanuts", "make it two", "yes"]) {
  messages.push({ role: "user", content: text });
  const started = Date.now();
  const result = await runGenie({ user, token, messages });
  const steps = await result.steps;
  const calls = steps.flatMap((s) => s.toolCalls.map((c) => `${c.toolName}(${JSON.stringify(c.input).slice(0, 80)})`));
  messages.push(...(await result.response).messages);
  console.log(`\n> ${text}\n  tools: ${calls.join(" | ") || "none"}\n  genie: ${(await result.text).trim()}\n  (${Date.now() - started} ms, ${(await result.totalUsage).totalTokens} tokens)`);
}
process.exit(0);
