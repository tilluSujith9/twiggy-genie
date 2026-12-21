import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { beforeAll, describe, expect, it } from "vitest";
import { setDb } from "@/db/client";
import { POST } from "@/app/mcp/route";
import { setNow } from "@/lib/clock";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

const REQUIRED = ["search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order"];
let token = "";

async function connect(bearer: string): Promise<Client> {
  const client = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
    requestInit: { headers: { authorization: `Bearer ${bearer}` } },
    fetch: async (url, init) => POST(new Request(url, init)),
  });
  await client.connect(transport);
  return client;
}
type Result = { isError?: boolean; structuredContent?: Record<string, any>; content?: { type: string; text: string }[] };
const errorOf = (r: Result) => JSON.parse(r.content![0].text).error;
const call = async (c: Client, name: string, args: Record<string, unknown> = {}) => (await c.callTool({ name, arguments: args })) as Result;

beforeAll(async () => {
  const db = await seededDb();
  setDb(db);
  setNow(ist("12:00"));
  token = (await makeUser(db, { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 600 })).token;
});

describe("MCP server", () => {
  it("tool schemas use portable JSON Schema (no type arrays like [\"string\", \"null\"])", async () => {
    const { tools } = await (await connect(token)).listTools();
    for (const t of tools) expect(JSON.stringify([t.inputSchema, t.outputSchema]), t.name).not.toMatch(/"type":\[/);
  });

  it("rejects requests without a valid bearer token", async () => {
    const res = await POST(new Request("http://localhost/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }));
    expect(res.status).toBe(401);
    await expect(connect("wrong")).rejects.toThrow();
  });

  it("lists the required tools, each with input and output schemas", async () => {
    const { tools } = await (await connect(token)).listTools();
    for (const name of REQUIRED) {
      const tool = tools.find((t) => t.name === name);
      expect(tool, name).toBeDefined();
      expect(tool!.inputSchema.type).toBe("object");
      expect(tool!.outputSchema?.type, name).toBe("object");
    }
  });

  it("orders end to end through the tools", async () => {
    const c = await connect(token);
    const search = await call(c, "search_restaurants", { query: "dosa" });
    expect(search.structuredContent!.results[0].restaurant_id).toBe("r02");
    const menu = await call(c, "get_menu", { restaurant_id: "r02" });
    expect(menu.structuredContent!.dishes.length).toBeGreaterThan(0);
    await call(c, "add_to_cart", { dish_id: "r02-d01", quantity: 2 });
    expect((await call(c, "view_cart")).structuredContent!.total).toBe(250);
    const preview = await call(c, "preview_order");
    const placed = await call(c, "place_order", { confirmation_id: preview.structuredContent!.confirmation_id });
    expect(placed.isError).toBeFalsy();
    const order = placed.structuredContent!;
    expect(order.status).toBe("PLACED");
    expect((await call(c, "track_order", { order_id: order.order_id })).structuredContent!.order_id).toBe(order.order_id);
    expect((await call(c, "cancel_order", { order_id: order.order_id })).structuredContent!.status).toBe("CANCELLED");
  });

  it("refuses place_order without a real confirmation id", async () => {
    const c = await connect(token);
    const r = await call(c, "place_order", { confirmation_id: "cnf_made_up" });
    expect(r.isError).toBe(true);
    expect(r.structuredContent).toBeUndefined(); // errors must not be validated against the output schema
    expect(errorOf(r).code).toBe("INVALID_CONFIRMATION");
  });

  it("refuses an allergen dish as a tool error, not a crash", async () => {
    const c = await connect(token);
    const r = await call(c, "add_to_cart", { dish_id: "r04-d02" });
    expect(r.isError).toBe(true);
    expect(r.structuredContent).toBeUndefined();
    expect(errorOf(r).code).toBe("ALLERGEN");
  });
});
