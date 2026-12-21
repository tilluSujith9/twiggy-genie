import { convertToModelMessages, type UIMessage } from "ai";
import { runGenie } from "@/agent/run";
import { bearerToken, route } from "@/lib/http";

export const maxDuration = 60;

export const POST = route(async ({ req, user }) => {
  const { messages } = (await req.json()) as { messages: UIMessage[] };
  const result = await runGenie({ user: user!, token: bearerToken(req)!, messages: await convertToModelMessages(messages.slice(-30)) });
  return result.toUIMessageStreamResponse();
});
