import { isStepCount, streamText, type ModelMessage } from "ai";
import type { User } from "@/db/schema";
import { now } from "@/lib/clock";
import { demoModel } from "./demo";
import { gatePlaceOrder, MAX_STEPS, previewIdsBefore, stepSettings, toolsForTurn } from "./policy";
import { systemPrompt } from "./prompt";
import { createGenieTools } from "./tools";

function lastUserText(messages: ModelMessage[]): string {
  const last = [...messages].reverse().find((m) => m.role === "user");
  if (!last) return "";
  if (typeof last.content === "string") return last.content;
  return last.content.map((p) => (p.type === "text" ? p.text : "")).join(" ");
}

/** GENIE_DEMO=1: a scripted stand-in for Claude (no AI calls), for offline demos and tests. The tools
 * and the order rules are the real ones. */
export async function runDemoGenie(opts: { user: User; token: string; messages: ModelMessage[]; extraContext?: string }) {
  const { tools, close } = await createGenieTools(opts.token);
  const lastText = lastUserText(opts.messages);
  return streamText({
    model: demoModel(),
    system: systemPrompt(opts.user, now(), opts.extraContext),
    messages: opts.messages,
    tools: gatePlaceOrder(tools, lastText, previewIdsBefore(opts.messages)),
    activeTools: toolsForTurn(lastText, previewIdsBefore(opts.messages, true).size > 0),
    stopWhen: isStepCount(MAX_STEPS),
    prepareStep: ({ stepNumber }) => stepSettings(stepNumber),
    onFinish: () => void close(),
    onError: () => void close(),
  });
}
