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
  it("a yes right after a preview can only place it: no new preview, no cart changes", async () => {
    const { toolsForTurn } = await import("@/agent/policy");
    expect(toolsForTurn("yes", true)).toEqual(["view_cart", "place_order", "track_order"]);
    expect(toolsForTurn("haan, place it", true)).toEqual(["view_cart", "place_order", "track_order"]);
  });

  it("a yes to anything else (a clarifying question) keeps every tool", async () => {
    const { toolsForTurn } = await import("@/agent/policy");
    expect(toolsForTurn("yes", false)).toBeUndefined();
  });

  it("allows every tool on any other message", async () => {
    const { toolsForTurn } = await import("@/agent/policy");
    expect(toolsForTurn("make it two", true)).toBeUndefined();
    expect(toolsForTurn("pav bhaji please", false)).toBeUndefined();
  });
});

describe("previewIdsBefore, latest turn only", () => {
  it("only counts the preview from the turn just before the user's message", async () => {
    const { previewIdsBefore } = await import("@/agent/policy");
    const pv = (id: string) => ({ role: "tool", content: [{ type: "tool-result", toolName: "preview_order", output: { value: { structuredContent: { confirmation_id: id } } } }] });
    const old = [{ role: "user", content: "dosa" }, pv("cnf_old"), { role: "user", content: "yes" }, { role: "assistant", content: "Placed." }, { role: "user", content: "spicy one?" }, { role: "assistant", content: "Spicy dosa?" }, { role: "user", content: "yes" }];
    expect([...previewIdsBefore(old, true)]).toEqual([]);
    expect([...previewIdsBefore(old)]).toEqual(["cnf_old"]);
    const fresh = [{ role: "user", content: "dosa" }, pv("cnf_new"), { role: "user", content: "yes" }];
    expect([...previewIdsBefore(fresh, true)]).toEqual(["cnf_new"]);
  });
});

describe("cartContext", () => {
  it("tells Genie what is already in the cart", async () => {
    const { cartContext } = await import("@/agent/prompt");
    const cart = { restaurant_name: "Spice Route Biryani", items: [{ dish_id: "r01-d01", name: "Chicken Dum Biryani", quantity: 1, line_total: 320 }], total: 350 };
    const text = cartContext(cart as never);
    expect(text).toContain("1 x Chicken Dum Biryani (r01-d01)");
    expect(text).toContain("Spice Route Biryani");
    expect(text).toMatch(/already/i);
  });
  it("says the cart is empty when it is", async () => {
    const { cartContext } = await import("@/agent/prompt");
    expect(cartContext({ restaurant_name: null, items: [], total: 0 } as never)).toMatch(/empty/i);
  });
});
