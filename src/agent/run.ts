import { setDefaultResultOrder } from "node:dns";
import { google } from "@ai-sdk/google";
import { isStepCount, streamText, type ModelMessage } from "ai";
import type { User } from "@/db/schema";
import { now } from "@/lib/clock";
import { demoModel } from "./demo";
import { gatePlaceOrder, MAX_STEPS, previewIdsBefore, stepSettings, toolsForTurn } from "./policy";
import { systemPrompt } from "./prompt";
import { createGenieTools } from "./tools";

// Some networks black-hole IPv6 to Google; Node would wait ~90 s before falling back.
setDefaultResultOrder("ipv4first");

export const modelId = () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

function lastUserText(messages: ModelMessage[]): string {
  const last = [...messages].reverse().find((m) => m.role === "user");
  if (!last) return "";
  if (typeof last.content === "string") return last.content;
  return last.content.map((p) => (p.type === "text" ? p.text : "")).join(" ");
}

/** One Genie turn: streams the reply while the model calls Twiggy's MCP tools. */
export async function runGenie(opts: { user: User; token: string; messages: ModelMessage[]; extraContext?: string }) {
  const { tools, close } = await createGenieTools(opts.token);
  const lastText = lastUserText(opts.messages);
  const result = streamText({
    // GENIE_DEMO=1: a scripted stand-in for the model (no AI quota); tools and rules stay real.
    model: process.env.GENIE_DEMO === "1" ? demoModel() : google(modelId()),
    system: systemPrompt(opts.user, now(), opts.extraContext),
    messages: opts.messages,
    tools: gatePlaceOrder(tools, lastText, previewIdsBefore(opts.messages)),
    activeTools: toolsForTurn(lastText, previewIdsBefore(opts.messages, true).size > 0),
    stopWhen: isStepCount(MAX_STEPS),
    prepareStep: ({ stepNumber }) => stepSettings(stepNumber),
    onFinish: () => void close(),
    onError: ({ error }) => {
      console.error("genie stream error:", (error as Error)?.message ?? error);
      void close();
    },
  });
  return result;
}
