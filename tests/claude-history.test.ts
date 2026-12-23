import { describe, expect, it } from "vitest";
import { toClaudeMessages } from "@/agent/history";

const out = (data: unknown) => ({ structuredContent: data, content: [{ type: "text", text: JSON.stringify(data) }] });

describe("chat history becomes Claude messages", () => {
  it("turns each tool step into a tool_use and its tool_result, then the reply", () => {
    const ui = [
      { role: "user", parts: [{ type: "text", text: "dosa" }] },
      { role: "assistant", parts: [
        { type: "step-start" },
        { type: "dynamic-tool", toolName: "search_restaurants", toolCallId: "toolu_1", state: "output-available", input: { query: "dosa" }, output: out({ results: [] }) },
        { type: "step-start" },
        { type: "text", text: "Here are a few." },
      ] },
      { role: "user", parts: [{ type: "text", text: "the first one" }] },
    ];
    expect(toClaudeMessages(ui as never)).toEqual([
      { role: "user", content: [{ type: "text", text: "dosa" }] },
      { role: "assistant", content: [{ type: "tool_use", id: "toolu_1", name: "search_restaurants", input: { query: "dosa" } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1", content: '{"results":[]}', is_error: false }] },
      { role: "assistant", content: [{ type: "text", text: "Here are a few." }] },
      { role: "user", content: [{ type: "text", text: "the first one" }] },
    ]);
  });

  it("starts with the user, skips unfinished tool calls and empty turns, and makes ids valid", () => {
    const ui = [
      { role: "assistant", parts: [{ type: "text", text: "left over" }] },
      { role: "user", parts: [{ type: "text", text: "hi" }] },
      { role: "assistant", parts: [
        { type: "tool-view_cart", toolCallId: "call:1/x", state: "output-available", input: {}, output: { isError: true, content: [{ type: "text", text: "nope" }] } },
        { type: "tool-add_to_cart", toolCallId: "c2", state: "input-available", input: {} },
        { type: "text", text: "  " },
      ] },
      { role: "assistant", parts: [] },
    ];
    expect(toClaudeMessages(ui as never)).toEqual([
      { role: "user", content: [{ type: "text", text: "hi" }] },
      { role: "assistant", content: [{ type: "tool_use", id: "call_1_x", name: "view_cart", input: {} }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "call_1_x", content: "nope", is_error: true }] },
    ]);
  });
});
