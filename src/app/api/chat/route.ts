import { convertToModelMessages, type UIMessage } from "ai";
import { runGenie } from "@/agent/run";
import { cartContext } from "@/agent/prompt";
import { viewCart } from "@/domain/cart";
import { usualContext, usualOrder } from "@/domain/preferences";
import { now } from "@/lib/clock";
import { bearerToken, route } from "@/lib/http";

export const maxDuration = 60;

export const POST = route(async ({ db, req, user }) => {
  const { messages } = (await req.json()) as { messages: UIMessage[] };
  const result = await runGenie({
    user: user!,
    token: bearerToken(req)!,
    messages: await convertToModelMessages(messages.slice(-30)),
    extraContext: [cartContext(await viewCart(db, user!, now())), usualContext(await usualOrder(db, user!, now()))].filter(Boolean).join("\n"),
  });
  return result.toUIMessageStreamResponse();
});
