import { convertToModelMessages, createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from "ai";
import { claudeErrorText, claudeTurn } from "@/agent/claude";
import { toClaudeMessages } from "@/agent/history";
import { previewIdsBefore } from "@/agent/policy";
import { cartContext } from "@/agent/prompt";
import { runDemoGenie } from "@/agent/run";
import { viewCart } from "@/domain/cart";
import { usualContext, usualOrder } from "@/domain/preferences";
import { now } from "@/lib/clock";
import { bearerToken, route } from "@/lib/http";

export const maxDuration = 60;

export const POST = route(async ({ db, req, user }) => {
  const { messages } = (await req.json()) as { messages: UIMessage[] };
  const ui = messages.slice(-30);
  const token = bearerToken(req)!;
  const extraContext = [cartContext(await viewCart(db, user!, now())), usualContext(await usualOrder(db, user!, now()))].filter(Boolean).join("\n");

  if (process.env.GENIE_DEMO === "1") {
    const result = await runDemoGenie({ user: user!, token, messages: await convertToModelMessages(ui), extraContext });
    return result.toUIMessageStreamResponse();
  }

  const last = [...ui].reverse().find((m) => m.role === "user");
  const lastUserText = (last?.parts ?? []).map((p) => (p.type === "text" ? p.text : "")).join(" ");
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      await claudeTurn({
        user: user!,
        token,
        history: toClaudeMessages(ui),
        lastUserText,
        shownPreviews: previewIdsBefore(ui),
        previewJustShown: previewIdsBefore(ui, true).size > 0,
        extraContext,
        signal: req.signal,
        on: {
          stepStart: () => writer.write({ type: "start-step" }),
          stepEnd: () => writer.write({ type: "finish-step" }),
          textStart: (id) => writer.write({ type: "text-start", id }),
          textDelta: (id, delta) => writer.write({ type: "text-delta", id, delta }),
          textEnd: (id) => writer.write({ type: "text-end", id }),
          toolStart: (toolCallId, toolName) => writer.write({ type: "tool-input-start", toolCallId, toolName, dynamic: true }),
          toolInput: (toolCallId, toolName, input) => writer.write({ type: "tool-input-available", toolCallId, toolName, input, dynamic: true }),
          toolOutput: (toolCallId, output) => writer.write({ type: "tool-output-available", toolCallId, output, dynamic: true }),
        },
      });
      writer.write({ type: "finish" });
    },
    onError: (e) => {
      console.error("genie error:", e);
      return claudeErrorText(e);
    },
  });
  return createUIMessageStreamResponse({ stream });
});
