import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { POST as mcpRoute } from "@/app/mcp/route";

export type McpResult = { isError?: boolean; content?: { type: string; text?: string }[]; structuredContent?: unknown };

/** Genie reaches Twiggy only through its MCP server, the same tools external assistants use.
 * Calls go to the /mcp route handler in-process (no network hop), authenticated with the user's token. */
export async function openGenieTools(token: string) {
  const client = new Client({ name: "twiggy-genie", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("http://twiggy.internal/mcp"), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
    fetch: (url, init) => mcpRoute(new Request(url, init)),
  });
  await client.connect(transport);
  const { tools } = await client.listTools();
  return {
    tools,
    call: async (name: string, args: unknown) => (await client.callTool({ name, arguments: (args ?? {}) as Record<string, unknown> })) as McpResult,
    close: () => client.close(),
  };
}
