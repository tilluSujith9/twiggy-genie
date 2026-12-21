import { beforeAll, describe, expect, it } from "vitest";
import { setDb } from "@/db/client";
import { gatePlaceOrder, isExplicitYes } from "@/agent/policy";
import { createGenieTools } from "@/agent/tools";
import { setNow } from "@/lib/clock";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

describe("isExplicitYes", () => {
  it.each(["yes", "Yes!", "yep", "yeah go ahead", "haan", "haan place kar do", "confirm", "place it", "ok, order it", "yes, place the order", "sure"])("'%s' is a yes", (t) => {
    expect(isExplicitYes(t)).toBe(true);
  });
  it.each(["yes but make it two", "is it spicy?", "no", "make it two", "not yet", "yes?", "what's the total", "don't order", "nahi", "", "ok wait, swap the paneer"])("'%s' is not a yes", (t) => {
    expect(isExplicitYes(t)).toBe(false);
  });
});

describe("gatePlaceOrder", () => {
  const calls: unknown[] = [];
  const tools = { place_order: { execute: async (args: unknown, _options?: unknown) => (calls.push(args), { ok: true }) }, view_cart: { execute: async () => ({}) } };

  it("blocks place_order unless the user's last message is an explicit yes", async () => {
    const gated = gatePlaceOrder(tools, "make it two");
    const r = await gated.place_order.execute({ confirmation_id: "cnf_x" }, {} as never);
    expect(r).toMatchObject({ isError: true });
    expect(JSON.parse((r as unknown as { content: { text: string }[] }).content[0].text).error.code).toBe("NEEDS_USER_YES");
    expect(calls).toHaveLength(0);
  });

  it("allows place_order after a yes", async () => {
    const gated = gatePlaceOrder(tools, "yes please");
    await gated.place_order.execute({ confirmation_id: "cnf_x" }, {} as never);
    expect(calls).toHaveLength(1);
  });
});

describe("createGenieTools", () => {
  beforeAll(async () => {
    const db = await seededDb();
    setDb(db);
    setNow(ist("12:00"));
  });

  it("loads Twiggy's tools over MCP with the user's token", async () => {
    const db = await seededDb();
    setDb(db);
    const { token } = await makeUser(db);
    const { tools, close } = await createGenieTools(token);
    expect(Object.keys(tools)).toEqual(expect.arrayContaining(["search_restaurants", "add_to_cart", "preview_order", "place_order"]));
    await close();
  });
});

describe("stepSettings", () => {
  it("forces a written reply on the last step so a turn never ends silently", async () => {
    const { stepSettings, MAX_STEPS } = await import("@/agent/policy");
    expect(stepSettings(0)).toEqual({});
    expect(stepSettings(MAX_STEPS - 2)).toEqual({});
    expect(stepSettings(MAX_STEPS - 1)).toEqual({ toolChoice: "none" });
  });
});

describe("toolsForTurn", () => {
  it("on an explicit yes, only allows confirming tools so the cart can't change", async () => {
    const { toolsForTurn } = await import("@/agent/policy");
    expect(toolsForTurn("yes")).toEqual(["view_cart", "preview_order", "place_order", "track_order"]);
    expect(toolsForTurn("haan, place it")).toEqual(["view_cart", "preview_order", "place_order", "track_order"]);
  });

  it("allows every tool on any other message", async () => {
    const { toolsForTurn } = await import("@/agent/policy");
    expect(toolsForTurn("make it two")).toBeUndefined();
    expect(toolsForTurn("pav bhaji please")).toBeUndefined();
  });
});
