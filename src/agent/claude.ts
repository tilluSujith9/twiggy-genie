import Anthropic from "@anthropic-ai/sdk";
import type { User } from "@/db/schema";
import { now } from "@/lib/clock";
import { resultText } from "./history";
import { openGenieTools, type McpResult } from "./mcp";
import { gatePlaceOrder, MAX_STEPS, toolsForTurn } from "./policy";
import { systemPrompt } from "./prompt";

// Genie's agent loop on Claude (Messages API, manual loop): the loop is ours so the order rules stay
// in code: place_order runs only after an explicit yes to a total the user saw, and the last step
// must answer in words.

export const claudeModel = () => process.env.CLAUDE_MODEL || "claude-opus-5-5";
// Chat replies are short and the rules live in code, so low effort keeps Genie quick.
const effort = () => (process.env.CLAUDE_EFFORT as "low" | "medium" | "high" | undefined) || "low";

export type ToolCall = { id: string; name: string; input: unknown; output: McpResult };
export type TurnEvents = {
  stepStart?: () => void;
  stepEnd?: () => void;
  textStart?: (id: string) => void;
  textDelta?: (id: string, delta: string) => void;
  textEnd?: (id: string) => void;
  toolStart?: (id: string, name: string) => void;
  toolInput?: (id: string, name: string, input: unknown) => void;
  toolOutput?: (id: string, output: McpResult) => void;
};
export type TurnResult = { appended: Anthropic.Beta.BetaMessageParam[]; text: string; calls: ToolCall[]; usage: { input: number; output: number } };

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

const unknownTool = (name: string): McpResult => ({ isError: true, content: [{ type: "text", text: JSON.stringify({ error: { code: "UNKNOWN_TOOL", message: `No tool named ${name}.` } }) }] });

/**
 * One Genie turn. `history` ends with the user's new message. `shownPreviews` are the confirmation
 * ids from previews the user has seen; `previewJustShown` is true when the last reply showed one.
 */
export async function claudeTurn(opts: {
  user: User;
  token: string;
  history: Anthropic.Beta.BetaMessageParam[];
  lastUserText: string;
  shownPreviews: Set<string>;
  previewJustShown: boolean;
  extraContext?: string;
  on?: TurnEvents;
  signal?: AbortSignal;
}): Promise<TurnResult> {
  const on = opts.on ?? {};
  const mcp = await openGenieTools(opts.token);
  try {
    const allowed = toolsForTurn(opts.lastUserText, opts.previewJustShown);
    // Sorted and fixed for the whole turn, so each step reuses the cached prefix.
    const tools: Anthropic.Beta.BetaToolUnion[] = mcp.tools
      .filter((t) => !allowed || allowed.includes(t.name))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => ({ name: t.name, description: t.description ?? "", input_schema: t.inputSchema as Anthropic.Beta.BetaTool.InputSchema }));
    const run = gatePlaceOrder(
      Object.fromEntries(mcp.tools.map((t) => [t.name, { execute: (args: unknown) => mcp.call(t.name, args) }])) as Record<string, { execute: (args: unknown, o?: unknown) => Promise<McpResult> | McpResult }>,
      opts.lastUserText,
      opts.shownPreviews,
    );
    const system = systemPrompt(opts.user, now(), opts.extraContext);

    const appended: Anthropic.Beta.BetaMessageParam[] = [];
    const calls: ToolCall[] = [];
    const usage = { input: 0, output: 0 };
    let text = "";

    for (let step = 0; step < MAX_STEPS; step++) {
      on.stepStart?.();
      const stream = anthropic().beta.messages.stream(
        {
          model: claudeModel(),
          max_tokens: 16000,
          // If a safety classifier declines, the API reruns the request on a fallback model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system,
          cache_control: { type: "ephemeral" },
          output_config: { effort: effort() },
          tools,
          // The last allowed step must answer in words, so a turn never ends silently.
          tool_choice: step >= MAX_STEPS - 1 ? { type: "none" } : { type: "auto" },
          messages: [...opts.history, ...appended],
        },
        { signal: opts.signal },
      );

      // Stream each text block to the screen as it's written; tool calls show as steps.
      const open = new Map<number, string>();
      for await (const ev of stream) {
        if (ev.type === "content_block_start") {
          if (ev.content_block.type === "text") {
            const id = crypto.randomUUID();
            open.set(ev.index, id);
            on.textStart?.(id);
          } else if (ev.content_block.type === "tool_use") on.toolStart?.(ev.content_block.id, ev.content_block.name);
        } else if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
          const id = open.get(ev.index);
          if (id) on.textDelta?.(id, ev.delta.text);
        } else if (ev.type === "content_block_stop" && open.has(ev.index)) {
          on.textEnd?.(open.get(ev.index)!);
          open.delete(ev.index);
        }
      }
      const message = await stream.finalMessage();
      usage.input += message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0) + (message.usage.cache_creation_input_tokens ?? 0);
      usage.output += message.usage.output_tokens;
      // Passed back exactly as returned (thinking included) for the next step of this turn.
      appended.push({ role: "assistant", content: message.content as Anthropic.Beta.BetaContentBlockParam[] });
      text += message.content.map((b) => (b.type === "text" ? b.text : "")).join("");

      if (message.stop_reason === "refusal") {
        const id = crypto.randomUUID();
        const sorry = "I can't help with that one. Ask me about food, your bill or an order.";
        on.textStart?.(id);
        on.textDelta?.(id, sorry);
        on.textEnd?.(id);
        text += sorry;
        on.stepEnd?.();
        break;
      }
      const uses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (!uses.length) {
        on.stepEnd?.();
        break;
      }
      if (message.stop_reason === "max_tokens") throw new Error("Genie's reply was cut off. Send your message again.");

      // One at a time: they change the same bill.
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const use of uses) {
        on.toolInput?.(use.id, use.name, use.input);
        const output = (await (run[use.name]?.execute(use.input) ?? unknownTool(use.name))) as McpResult;
        on.toolOutput?.(use.id, output);
        calls.push({ id: use.id, name: use.name, input: use.input, output });
        results.push({ type: "tool_result", tool_use_id: use.id, content: resultText(output), is_error: !!output.isError });
      }
      appended.push({ role: "user", content: results });
      on.stepEnd?.();
    }
    return { appended, text, calls, usage };
  } finally {
    await mcp.close().catch(() => {});
  }
}

/** A short, plain message for the chat when Claude can't be reached. */
export function claudeErrorText(e: unknown): string {
  if (e instanceof Anthropic.CredentialsError || e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return "Genie's AI key is missing or not valid";
  if (e instanceof Anthropic.RateLimitError) return "Genie is getting a lot of requests right now. Wait a few seconds";
  if (e instanceof Anthropic.APIConnectionError) return "Genie couldn't reach its AI";
  if (e instanceof Anthropic.InternalServerError) return "Genie's AI is busy right now";
  if (e instanceof Anthropic.APIError) return `Genie's AI returned an error (${e.status})`;
  return (e as Error)?.message || "Something went wrong";
}
