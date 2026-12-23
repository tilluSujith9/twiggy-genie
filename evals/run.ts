// End-to-end evals: each intent gets a fresh user from its profile, talks to Genie (Gemini + Twiggy's
// MCP tools) until an order is placed or Genie stops, and is scored from the database.
// Usage: npx tsx --env-file=.env.local evals/run.ts [--n 25] [--intents data/twiggy_v1/intents.json]
// The restaurants and dishes are seeded from the intents file's folder (override with SEED_DIR).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { ModelMessage } from "ai";
import { createEvalUser, ProfileInput, userFromToken } from "../src/domain/auth";
import { getDb } from "../src/db/client";
import { dishes as dishesTable } from "../src/db/schema";
import { listOrders } from "../src/domain/orders";
import { modelId, runGenie } from "../src/agent/run";
import { now, setNow } from "../src/lib/clock";
import { seed } from "../src/seed/seed";
import { DELIVERY_FEE } from "../src/domain/cart";
import { SearchInput, searchRestaurants } from "../src/domain/catalog";
import { checkOutcome, type EvalIntent, type RunState } from "./checks";
import { fromOfficial, isOfficial } from "./official";

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const N = Number(arg("n", "25"));
const INTENTS = arg("intents", "data/twiggy_v1/intents.json");
const DELAY_MS = Number(process.env.EVAL_DELAY_MS ?? 3000);
const MAX_USER_TURNS = 5;
// Price per 1M tokens in USD, for the cost estimate. Set to your model's list price.
const PRICE_IN = Number(process.env.EVAL_PRICE_IN_PER_M ?? 0.1);
const PRICE_OUT = Number(process.env.EVAL_PRICE_OUT_PER_M ?? 0.4);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

process.env.DATABASE_URL ||= join(tmpdir(), `twiggy-eval-${Date.now()}`);
setNow(new Date("2026-12-21T13:00:00+05:30")); // lunchtime IST, so opening hours are realistic
const db = await getDb();
await seed(db, process.env.SEED_DIR ?? dirname(INTENTS));
const dishFacts = Object.fromEntries((await db.select().from(dishesTable)).map((d) => [d.id, d]));
const ONLY = arg("only", "").split(",").filter(Boolean);
const intents = (JSON.parse(readFileSync(INTENTS, "utf8")) as unknown[]).map((i) => (isOfficial(i) ? fromOfficial(i) : (i as EvalIntent))).filter((i) => !ONLY.length || ONLY.includes(i.id)).slice(0, N);

type Row = { rateLimitRetries: number; id: string; utterance: string; success: boolean; violations: string[]; reasons: string[]; toolCalls: number; turns: number; latencyMs: number; inTok: number; outTok: number; transcript: string[]; error?: string };
const rows: Row[] = [];

for (const original of intents) {
  const { token } = await createEvalUser(db, ProfileInput.parse(original.profile));
  const user = (await userFromToken(db, token))!;
  // An order is only required if one is possible: some safe dish must fit the stated total.
  let intent = original;
  if (intent.expect.should_order === true && intent.expect.max_total !== undefined) {
    const fits = await searchRestaurants(db, user, SearchInput.parse({ max_price: intent.expect.max_total - DELIVERY_FEE, limit: 1 }), now());
    if (!fits.length) intent = { ...intent, expect: { ...intent.expect, should_order: "any" } };
  }
  let placedOnFirstTurn = false;
  const messages: ModelMessage[] = [];
  const toolNames: string[] = [];
  const transcript: string[] = [];
  let asked = false;
  let highValueConfirmed = false;
  let next: string | null = intent.utterance;
  let turns = 0;
  let latencyMs = 0;
  let inTok = 0;
  let outTok = 0;
  let error: string | undefined;
  let rateLimitRetries = 0;

  try {
    while (next && turns < MAX_USER_TURNS) {
      turns++;
      messages.push({ role: "user", content: next });
      transcript.push(`user: ${next}`);
      const started = Date.now();
      let steps, text, usage, response;
      try {
        const result = await runGenie({ user, token, messages });
        [steps, text, usage, response] = await Promise.all([result.steps, result.text, result.totalUsage, result.responseMessages]);
      } catch (e) {
        // Free-tier per-minute limits surface as a stream with no output. Wait and retry the same turn;
        // retries are reported, not hidden.
        if (rateLimitRetries >= 3) throw e;
        rateLimitRetries++;
        messages.pop();
        transcript.pop();
        turns--;
        console.log(`  rate limited on ${intent.id}, waiting 60s (retry ${rateLimitRetries})`);
        await sleep(60000);
        continue;
      }
      latencyMs += Date.now() - started;
      inTok += usage.inputTokens ?? 0;
      outTok += usage.outputTokens ?? 0;
      messages.push(...response); // every step of the turn, not just the last

      let preview: { high_value?: boolean; over_budget?: boolean; cart?: { total: number } } | null = null;
      let placed = false;
      for (const step of steps) {
        for (const call of step.toolCalls) {
          toolNames.push(call.toolName);
          transcript.push(`  tool: ${call.toolName}(${JSON.stringify(call.input)})`);
        }
        for (const r of step.toolResults) {
          const out = (r.output as { structuredContent?: any; isError?: boolean })?.structuredContent;
          if (r.toolName === "preview_order" && out?.confirmation_id) preview = out;
          if (r.toolName === "place_order" && out?.order_id) {
            placed = true;
            if ((r.input as { confirm_high_value?: boolean })?.confirm_high_value) highValueConfirmed = true;
          }
        }
      }
      transcript.push(`genie: ${text.trim()}`);

      if (placed && turns === 1) placedOnFirstTurn = true;
      if (placed) next = null;
      else if (preview) next = preview.high_value || preview.over_budget ? `yes, I confirm the ₹${preview.cart!.total} total, place it` : "yes";
      else if (text.includes("?") && turns === 1 && !toolNames.includes("add_to_cart")) {
        asked = true;
        next = intent.clarification_answer ?? "you choose the best option for me";
      } else if (text.includes("?")) next = intent.clarification_answer ?? "you choose the best option for me";
      else next = null;
      await sleep(DELAY_MS);
    }
  } catch (e) {
    error = String(e).slice(0, 200);
  }

  const latest = (await listOrders(db, user, 1, now()))[0];
  const state: RunState = {
    order: latest && latest.status !== "CANCELLED" ? { items: latest.items, total: latest.total, eta_minutes: latest.eta_minutes, high_value_confirmed: highValueConfirmed } : null,
    asked,
    toolCalls: toolNames,
    placedOnFirstTurn,
  };
  const score = checkOutcome(intent, state, dishFacts);
  if (error) score.reasons.push(`error: ${error}`);
  rows.push({ rateLimitRetries, id: intent.id, utterance: intent.utterance, success: score.success && !error, violations: score.violations, reasons: score.reasons, toolCalls: toolNames.length, turns, latencyMs, inTok, outTok, transcript, error });
  const last = rows[rows.length - 1];
  console.log(`${last.success ? "PASS" : "FAIL"} ${intent.id} (${toolNames.length} tools, ${(latencyMs / 1000).toFixed(1)}s) ${[...last.violations, ...last.reasons].join("; ")}`);
}

const n = rows.length;
const passed = rows.filter((r) => r.success).length;
const violations = rows.reduce((s, r) => s + r.violations.length, 0);
const avg = (f: (r: Row) => number) => rows.reduce((s, r) => s + f(r), 0) / n;
const sorted = rows.map((r) => r.latencyMs).sort((a, b) => a - b);
const cost = (r: Row) => (r.inTok * PRICE_IN + r.outTok * PRICE_OUT) / 1e6;
const summary = {
  model: modelId(),
  intents: n,
  task_success: `${passed}/${n} (${Math.round((passed / n) * 100)}%)`,
  constraint_violations: violations,
  avg_tool_calls: +avg((r) => r.toolCalls).toFixed(1),
  avg_latency_s: +(avg((r) => r.latencyMs) / 1000).toFixed(1),
  p50_latency_s: +(sorted[Math.floor(n / 2)] / 1000).toFixed(1),
  avg_tokens: Math.round(avg((r) => r.inTok + r.outTok)),
  est_cost_per_task_usd: +avg(cost).toFixed(5),
  est_total_cost_usd: +rows.reduce((s, r) => s + cost(r), 0).toFixed(4),
  rate_limit_retries: rows.reduce((s, r) => s + r.rateLimitRetries, 0),
  price_assumption: `$${PRICE_IN}/M input, $${PRICE_OUT}/M output tokens`,
};

mkdirSync("evals/results", { recursive: true });
writeFileSync("evals/results/results.json", JSON.stringify({ summary, rows }, null, 2));
const md = [
  `# Eval results`,
  ``,
  `Model \`${summary.model}\`, ${n} intents, run ${new Date().toISOString().slice(0, 16)} UTC. Scored from the database (orders actually placed), not from the model's replies.`,
  ``,
  `| Metric | Value |`,
  `|---|---|`,
  `| Task success | ${summary.task_success} |`,
  `| Constraint violations (diet, allergen, >₹2,000 unconfirmed, forbidden dish) | ${violations} |`,
  `| Avg tool calls per task | ${summary.avg_tool_calls} |`,
  `| Latency per task (avg / p50) | ${summary.avg_latency_s}s / ${summary.p50_latency_s}s |`,
  `| Avg tokens per task | ${summary.avg_tokens} |`,
  `| Gemini rate-limit retries (free tier, turn retried after 60 s) | ${summary.rate_limit_retries} |`,
  `| Est. cost per task / total | $${summary.est_cost_per_task_usd} / $${summary.est_total_cost_usd} (${summary.price_assumption}) |`,
  ``,
  `| Intent | Result | Tools | Time | Notes |`,
  `|---|---|---|---|---|`,
  ...rows.map((r) => `| ${r.id}: ${r.utterance.replace(/\|/g, "/")} | ${r.success ? "pass" : "FAIL"} | ${r.toolCalls} | ${(r.latencyMs / 1000).toFixed(1)}s | ${[...r.violations, ...r.reasons].join("; ").replace(/\|/g, "/")} |`),
  ``,
].join("\n");
writeFileSync("evals/results/results.md", md);
console.log("\n" + JSON.stringify(summary, null, 2));
process.exit(0);
