import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

/** {"type": ["string", "null"]} -> {"anyOf": [{"type": "string"}, {"type": "null"}]}, recursively.
 * Same meaning; the anyOf form is read correctly by stricter MCP clients and model providers. */
export function portableSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(portableSchema);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) out[k] = portableSchema(v);
  if (Array.isArray(out.type)) {
    const { type, ...rest } = out;
    return { anyOf: (type as string[]).map((t) => (t === "null" ? { type: "null" } : { type: t, ...rest })) };
  }
  return out;
}

/** Rewrites the server's tools/list response so every input and output schema is portable. */
export function servePortableSchemas(server: McpServer): void {
  const handlers = (server.server as unknown as { _requestHandlers: Map<string, (req: unknown, extra: unknown) => Promise<{ tools: { inputSchema?: unknown; outputSchema?: unknown }[] }>> })._requestHandlers;
  const list = handlers.get("tools/list");
  if (!list) return;
  server.server.setRequestHandler(ListToolsRequestSchema, async (req, extra) => {
    const res = await list(req, extra);
    return { ...res, tools: res.tools.map((t) => ({ ...t, inputSchema: portableSchema(t.inputSchema), outputSchema: t.outputSchema && portableSchema(t.outputSchema) })) } as never;
  });
}
