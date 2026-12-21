import { createMCPClient } from "@ai-sdk/mcp";
import { POST as mcpRoute } from "@/app/mcp/route";

/** Genie reaches Twiggy only through its MCP server, the same tools external assistants use.
 * Calls go to the /mcp route handler in-process (no network hop), authenticated with the user's token. */
export async function createGenieTools(token: string) {
  const client = await createMCPClient({
    transport: {
      type: "http",
      url: "http://twiggy.internal/mcp",
      headers: { authorization: `Bearer ${token}` },
      fetch: (url, init) => mcpRoute(new Request(url, init)),
    },
  });
  return { tools: await client.tools(), close: () => client.close() };
}
