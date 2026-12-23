import type Anthropic from "@anthropic-ai/sdk";

// The chat keeps its history as UI messages (text and tool parts). Claude needs the same turns as
// messages: each tool step is an assistant tool_use followed by a user tool_result.
// Earlier turns' thinking isn't stored, so none is replayed: dropping all of it keeps the history valid.

type Part = { type: string; text?: string; toolName?: string; toolCallId?: string; state?: string; input?: unknown; output?: unknown };
type UIMsg = { role: string; parts?: Part[] };
type Block = Anthropic.Beta.BetaContentBlockParam;

/** The text Claude reads from an MCP tool result: its JSON text, or the whole result if there is none. */
export function resultText(output: unknown): string {
  const o = output as { content?: { type?: string; text?: string }[] } | null;
  const text = o?.content?.filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
  return text || JSON.stringify(output ?? null);
}

const toolNameOf = (p: Part) => (p.type === "dynamic-tool" ? p.toolName : p.type.startsWith("tool-") ? p.type.slice(5) : undefined);
// Claude's tool ids allow letters, digits, _ and -; histories from other models may hold others.
const safeId = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, "_");

export function toClaudeMessages(ui: readonly UIMsg[]): Anthropic.Beta.BetaMessageParam[] {
  const out: Anthropic.Beta.BetaMessageParam[] = [];
  const push = (role: "user" | "assistant", content: Block[]) => {
    // Claude's history starts with the user, and no turn is empty.
    if (content.length && (out.length || role === "user")) out.push({ role, content });
  };

  for (const m of ui) {
    const parts = m.parts ?? [];
    if (m.role === "user") {
      const text = parts.filter((p) => p.type === "text").map((p) => p.text ?? "").join("\n").trim();
      if (text) push("user", [{ type: "text", text }]);
      continue;
    }
    if (m.role !== "assistant") continue;
    let said: Block[] = [];
    let results: Block[] = [];
    const flush = () => {
      push("assistant", said);
      if (said.length) push("user", results);
      said = [];
      results = [];
    };
    for (const p of parts) {
      // A new step after tool calls: their results go back before the next assistant turn.
      if ((p.type === "step-start" || p.type === "text") && results.length) flush();
      if (p.type === "text" && p.text?.trim()) said.push({ type: "text", text: p.text });
      const name = toolNameOf(p);
      if (name && p.toolCallId && (p.state === "output-available" || p.state === "output-error")) {
        const id = safeId(p.toolCallId);
        said.push({ type: "tool_use", id, name, input: (p.input ?? {}) as Record<string, unknown> });
        const isError = p.state === "output-error" || !!(p.output as { isError?: boolean } | undefined)?.isError;
        results.push({ type: "tool_result", tool_use_id: id, content: resultText(p.output), is_error: isError });
      }
    }
    flush();
  }
  return out;
}
