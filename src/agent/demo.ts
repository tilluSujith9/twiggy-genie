import { fromHindi } from "@/domain/hindi";
// A scripted Genie for GENIE_DEMO=1: design work and walkthroughs without spending AI quota.
// It is a stand-in for the model only. Every action still goes through the real MCP tools, the
// cart and order rules, and the yes-gate on place_order.
import type { LanguageModelV4Prompt, LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { MockLanguageModelV4 } from "ai/test";
import { isExplicitYes } from "./policy";

type Decision = { tool: string; input: Record<string, unknown> } | { text: string };
type Msg = LanguageModelV4Prompt[number];
type Dish = { dish_id: string; name: string; price: number; spice?: number; eta_minutes?: number };

const KEYWORDS = ["biryani", "dosa", "idli", "paneer", "noodles", "chowmein", "momo", "pav", "chaat", "thali", "dal", "roti", "naan", "salad", "fish", "prawn", "chicken", "meetha", "dessert", "kulfi", "jamun", "rice", "curry", "roll", "soup"];
const FILLER = new Set(["i", "want", "some", "a", "an", "the", "me", "please", "pls", "give", "get", "order", "can", "you", "for", "and", "something", "kuch", "chahiye", "do", "de", "dena", "bhai", "would", "like", "to", "have", "need", "hmm", "not", "sure", "ok", "okay", "maybe", "no", "nah", "wait", "yes", "yeah", "haan", "nahi", "hi", "hello", "hey", "thanks", "thank"]);
/** "What's available?" and friends: show what's open rather than search for those words. */
const BROWSE = /what'?s? ?(is )?(available|there|open|good)|whats available|what do you have|what (can|should) i (get|order|eat)|show me (the )?(menu|everything|options|what)|\bmenu\b|recommend|suggest/;
const KINDS = "South Indian, North Indian, biryani, Chinese, street food, seafood, healthy bowls and desserts";
const SPICE = ["not spicy", "mild", "medium", "spicy", "hot", "very hot"];
const ORDINALS: Record<string, number> = { first: 0, "1st": 0, second: 1, "2nd": 1, third: 2, "3rd": 2 };

/** Search filters from a casual request. */
export function searchFor(text: string): Record<string, unknown> {
  const t = fromHindi(text).toLowerCase();
  const out: Record<string, unknown> = {};
  const word = KEYWORDS.find((k) => t.includes(k));
  if (word) out.query = word;
  if (/spicy|teekha|hot/.test(t)) out.spice_min = 3;
  const under = t.match(/under\s*₹?\s*(\d+)/);
  if (under) out.max_price = Number(under[1]) - 30; // the user's total includes ₹30 delivery
  const mins = t.match(/(\d+)\s*min/);
  if (mins) out.max_eta_minutes = Number(mins[1]);
  // A dish it has no keyword for: search the user's own words, so "chai" finds chai or nothing at all.
  if (!Object.keys(out).length && !/surprise|anything|random/.test(t) && !BROWSE.test(t)) {
    const words = t.replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w && !FILLER.has(w));
    if (words.length) out.query = words.join(" ");
  }
  return out;
}

const textOf = (m: Msg) => (Array.isArray(m.content) ? m.content.map((p) => ("text" in p && typeof p.text === "string" ? p.text : "")).join(" ") : String(m.content));

/** The tool result's payload: structured content, or the JSON in its text, with isError kept. */
function payload(output: unknown): { error?: { message?: string }; [k: string]: unknown } {
  let v = (output as { value?: unknown })?.value ?? output;
  if (Array.isArray(v)) v = (v.find((p: { type?: string }) => p?.type === "text") as { text?: string } | undefined)?.text ?? null;
  const r = (typeof v === "string" ? safeJson(v) : v) as { structuredContent?: unknown; content?: { text?: string }[]; isError?: boolean } | null;
  if (r?.structuredContent) return r.structuredContent as never;
  const inner = r?.content?.[0]?.text;
  return ((inner && safeJson(inner)) ?? r ?? {}) as never;
}
const safeJson = (s: string) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

const results = (msgs: Msg[]) =>
  msgs.flatMap((m) => (m.role === "tool" ? m.content.filter((p) => p.type === "tool-result").map((p) => ({ tool: p.toolName, data: payload(p.output) })) : []));

/** One dish per restaurant, as listed when browsing. */
const browsed = (search: { results?: { name: string; matching_dishes: Dish[] }[] }) =>
  (search.results ?? []).slice(0, 5).map((r) => ({ ...r.matching_dishes[0], restaurant: r.name }));

const offered = (search: { results?: { name: string; matching_dishes: Dish[] }[] }) =>
  (search.results ?? [])
    .flatMap((r) => r.matching_dishes.slice(0, 2).map((d) => ({ ...d, restaurant: r.name })))
    .filter((d, i, all) => all.findIndex((o) => o.name === d.name) === i) // the data repeats names; list each once
    .slice(0, 3);

type Filters = Record<string, unknown>;
type Item = { dish_id: string; quantity: number };

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, ek: 1, do: 2, teen: 3, char: 4 };

/** The quantity a follow-up asks for, or null if it isn't about quantity. */
function newQuantity(said: string, current: number): number | null {
  const t = said.toLowerCase();
  if (/\b(remove|delete) it\b|\bdon'?t want it\b/.test(t)) return 0;
  if (/\b(one more|another one|add another|ek aur)\b/.test(t)) return current + 1;
  const m = t.match(/\bmake (?:it|that) (\d+|[a-z]+)\b/) ?? t.match(/^\s*(\d+|[a-z]+) of (?:them|it|those)\b/);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBERS[m[1]];
  return n ? n : null;
}

/** The cart's dishes as the latest tool result showed them, the most recently added last. */
function cartItems(results: { tool: string; data: { [k: string]: unknown } }[]): Item[] {
  for (const r of [...results].reverse()) {
    const items = ((r.data.cart as { items?: Item[] } | undefined)?.items ?? (r.data.items as Item[] | undefined)) as Item[] | undefined;
    if (items?.length) return items;
  }
  return [];
}

/** A follow-up ("less spicy", "cheaper", ...) as a change to the last search; null for a new request. */
export function refine(said: string, prev: Filters, shown: Dish[]): Filters | null {
  const t = said.toLowerCase();
  const next: Filters = { ...prev };
  if (/less spicy|not spicy|milder/.test(t)) {
    delete next.spice_min;
    next.spice_max = 2;
  } else if (/spicier|more spicy/.test(t)) {
    delete next.spice_max;
    next.spice_min = 3;
  } else if (/cheaper/.test(t) && shown.length) next.max_price = Math.min(...shown.map((d) => d.price)) - 1;
  else if (/faster|quicker/.test(t) && shown.length) next.max_eta_minutes = Math.min(...shown.map((d) => d.eta_minutes ?? 60)) - 1;
  else if (!/other options|more options|show me more/.test(t)) return null;
  return next;
}

/** The input of the last search_restaurants call before the latest user message. */
function lastSearchInput(prompt: Msg[]): Filters {
  for (let i = prompt.length - 1; i >= 0; i--) {
    const m = prompt[i];
    if (m.role !== "assistant" || !Array.isArray(m.content)) continue;
    const call = [...m.content].reverse().find((p) => p.type === "tool-call" && p.toolName === "search_restaurants") as { input?: unknown } | undefined;
    if (call) return (typeof call.input === "string" ? safeJson(call.input) : call.input) ?? {};
  }
  return {};
}

/** The next step: a tool call, or the reply that ends the turn. */
export function decideDemo(prompt: Msg[]): Decision {
  const lastUser = prompt.map((m) => m.role).lastIndexOf("user");
  const raw = lastUser >= 0 ? textOf(prompt[lastUser]) : "";
  const hi = /[\u0900-\u097F]/.test(raw); // they wrote Hindi: answer in Hindi
  const said = fromHindi(raw);
  const thisTurn = results(prompt.slice(lastUser + 1));
  const earlier = results(prompt.slice(0, lastUser));
  const last = thisTurn[thisTurn.length - 1];

  if (last) {
    if (last.data.error) {
      const err = last.data.error as { code?: string; message?: string };
      const m = (err.message ?? "").match(/items from (.+?)\. Clear it before adding from (.+?)\.$/);
      if (err.code === "DIFFERENT_RESTAURANT" && m)
        return { text: `One bill takes dishes from one restaurant, and yours is from ${m[1]}. Add something else from ${m[1]}, or clear the bill first to order from ${m[2]}.` };
      return { text: `I can't do that: ${last.data.error.message}` };
    }
    if (last.tool === "search_restaurants") {
      const all = (last.data as { results?: { name: string; cuisines?: string[]; matching_dishes: Dish[] }[] }).results ?? [];
      if (BROWSE.test(said.toLowerCase()) && !searchFor(said).query && all.length) {
        const lines = all.slice(0, 5).map((r, i) => {
          const d = r.matching_dishes[0];
          return `${i + 1}. ${d.name} from ${r.name}${r.cuisines?.[0] ? ` (${r.cuisines[0]})` : ""}: ₹${d.price}, about ${d.eta_minutes} min`;
        });
        return { text: `Here's some of what's open near you:\n${lines.join("\n")}\nWant one of these, or tell me a cuisine or a mood.` };
      }
      const top = offered(last.data as never);
      if (!top.length) {
        const t = said.toLowerCase();
        if (/cheaper/.test(t)) return { text: "Nothing cheaper is open right now. The dishes above are the best prices I found." };
        if (/faster|quicker/.test(t)) return { text: "Nothing faster is open right now. The dishes above are the quickest I found." };
        if (/less spicy|not spicy|milder|spicier|more spicy|other options|more options/.test(t)) return { text: `Nothing ${/spicier|more spicy/.test(t) ? "spicier" : /other|more options/.test(t) ? "else" : "milder"} fits right now. The dishes above are the closest I found.` };
        const q = searchFor(said).query;
        if (hi && q) return { text: `आपके पास खुले किसी रेस्टोरेंट में "${q}" नहीं है। Twiggy पर ${KINDS} मिलते हैं।` };
        return { text: q ? `Nothing open near you has "${q}" on the menu. Twiggy has ${KINDS}. Say "show me what's available" to browse.` : "I couldn't find anything open that fits. Want me to relax the price or the delivery time?" };
      }
      const lines = top.map((d, i) => `${i + 1}. ${d.name} from ${d.restaurant}: ₹${d.price}, ${SPICE[d.spice ?? 0]}, about ${d.eta_minutes} min`);
      if (hi) return { text: `ये विकल्प मिले:\n${top.map((d, i) => `${i + 1}. ${d.name}, ${d.restaurant}: ₹${d.price}, लगभग ${d.eta_minutes} मिनट`).join("\n")}\nकौन-सा जोड़ दूँ?` };
      return { text: `Here are a few that fit:\n${lines.join("\n")}\nWhich one should I add?` };
    }
    if (last.tool === "add_to_cart" || last.tool === "update_cart_item") return { tool: "preview_order", input: {} };
    if (last.tool === "preview_order") {
      const p = last.data as { cart?: { total: number; eta_minutes?: number | null }; eta_minutes?: number };
      if (hi) return { text: `आपका ऑर्डर ₹${p.cart?.total} का है, लगभग ${p.cart?.eta_minutes ?? p.eta_minutes} मिनट में पहुँचेगा। ऑर्डर कर दूँ?` };
      return { text: `Your order comes to ₹${p.cart?.total}, arriving in about ${p.cart?.eta_minutes ?? p.eta_minutes} min. Shall I place it?` };
    }
    if (last.tool === "place_order") {
      const o = last.data as { order_id?: string };
      if (hi) return { text: `हो गया! ऑर्डर ${o.order_id} दे दिया है। आगे की जानकारी यहीं मिलती रहेगी।` };
      return { text: `Done. Order ${o.order_id} is placed, and I'll keep you posted as it moves.` };
    }
    return { text: "Done." };
  }

  const preview = [...earlier].reverse().find((r) => r.tool === "preview_order");
  const confirmation = (preview?.data as { confirmation_id?: string } | undefined)?.confirmation_id;
  if (confirmation && isExplicitYes(said)) return { tool: "place_order", input: { confirmation_id: confirmation } };

  // "make it two", "one more", "remove it": change the dish most recently added.
  const items = cartItems(earlier);
  const target = items.length ? newQuantity(said, items[items.length - 1].quantity) : null;
  if (target !== null) return { tool: "update_cart_item", input: { dish_id: items[items.length - 1].dish_id, quantity: target } };

  // The bill's "Review my order", or asking for the total: show the preview.
  if (/final total|review (my )?order|check ?out|(what'?s|show me) my (total|order|bill)/i.test(said)) return { tool: "preview_order", input: {} };

  const picked = said.match(/\((D\d+)\)/);
  if (picked) return { tool: "add_to_cart", input: { dish_id: picked[1], quantity: 1 } };
  const ordinal = Object.keys(ORDINALS).find((k) => said.toLowerCase().includes(k));
  const lastSearch = [...earlier].reverse().find((r) => r.tool === "search_restaurants");
  if (ordinal && lastSearch) {
    const wasBrowse = !Object.keys(lastSearchInput(prompt.slice(0, lastUser))).length;
    const d = (wasBrowse ? browsed : offered)(lastSearch.data as never)[ORDINALS[ordinal]];
    if (d) return { tool: "add_to_cart", input: { dish_id: d.dish_id, quantity: 1 } };
  }
  if (lastSearch) {
    const shown = offered(lastSearch.data as never);
    if (/^\s*add it\b/i.test(said) && shown[0]) return { tool: "add_to_cart", input: { dish_id: shown[0].dish_id, quantity: 1 } };
    const refined = refine(said, lastSearchInput(prompt.slice(0, lastUser)), shown);
    if (refined) return { tool: "search_restaurants", input: refined };
  }
  return { tool: "search_restaurants", input: searchFor(said) };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const usage = { inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 0, text: 0, reasoning: 0 } };

/** The scripted Genie as an AI SDK model: tool calls after a short pause, replies typed out word by word. */
export function demoModel() {
  return new MockLanguageModelV4({
    provider: "demo",
    modelId: "scripted-genie",
    doStream: async ({ prompt }) => {
      const d = decideDemo(prompt);
      const stream = new ReadableStream<LanguageModelV4StreamPart>({
        async start(c) {
          c.enqueue({ type: "stream-start", warnings: [] });
          if ("tool" in d) {
            await sleep(700);
            c.enqueue({ type: "tool-call", toolCallId: `demo_${Date.now()}`, toolName: d.tool, input: JSON.stringify(d.input) });
            c.enqueue({ type: "finish", usage, finishReason: { unified: "tool-calls", raw: undefined } });
          } else {
            c.enqueue({ type: "text-start", id: "t" });
            for (const w of d.text.split(/(?<=\s)/)) {
              c.enqueue({ type: "text-delta", id: "t", delta: w });
              await sleep(35);
            }
            c.enqueue({ type: "text-end", id: "t" });
            c.enqueue({ type: "finish", usage, finishReason: { unified: "stop", raw: undefined } });
          }
          c.close();
        },
      });
      return { stream };
    },
  });
}
