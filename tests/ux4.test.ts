import { describe, expect, it } from "vitest";
import { liveLabel, mealtime, orderStage } from "@/components/turn";

const tool = (toolName: string, state: string, input: unknown = {}) => ({ type: "dynamic-tool", toolName, state, input });

describe("what Genie is doing right now", () => {
  it("names the search it's running", () => {
    expect(liveLabel([tool("search_restaurants", "input-available", { query: "pav bhaji" })] as never)).toBe("Looking for pav bhaji near you…");
    expect(liveLabel([tool("search_restaurants", "input-streaming", {})] as never)).toBe("Looking at what's open near you…");
  });
  it("names the other steps", () => {
    expect(liveLabel([tool("get_menu", "input-available")] as never)).toBe("Reading the menu…");
    expect(liveLabel([tool("add_to_cart", "input-available")] as never)).toBe("Adding it to your bill…");
    expect(liveLabel([tool("preview_order", "input-available")] as never)).toBe("Checking your total…");
    expect(liveLabel([tool("place_order", "input-available")] as never)).toBe("Placing your order…");
  });
  it("says nothing once Genie is writing or every step is done", () => {
    expect(liveLabel([tool("search_restaurants", "output-available"), { type: "text", text: "Here" }] as never)).toBeNull();
    expect(liveLabel([] as never)).toBeNull();
  });
});

describe("dishes for the time of day", () => {
  it("picks breakfast, lunch, snacks and dinner by the hour in India", () => {
    expect(mealtime(8).title).toBe("Breakfast picks");
    expect(mealtime(13).title).toBe("Lunch picks");
    expect(mealtime(17).title).toBe("Evening snacks");
    expect(mealtime(21).title).toBe("Dinner picks");
    expect(mealtime(2).title).toBe("Late-night picks");
    expect(mealtime(8).query).toBe("dosa");
  });
});

describe("order tracking card", () => {
  it("knows the step and whether it's still moving", () => {
    expect(orderStage("PLACED")).toEqual({ step: 0, label: "Order placed", live: true });
    expect(orderStage("OUT_FOR_DELIVERY")).toEqual({ step: 3, label: "On the way", live: true });
    expect(orderStage("DELIVERED")).toEqual({ step: 4, label: "Delivered", live: false });
    expect(orderStage("CANCELLED")).toEqual({ step: -1, label: "Cancelled", live: false });
  });
});

describe("start-screen picks are different dishes", () => {
  it("treats sizes of one dish as the same dish and keeps the first (best-rated)", async () => {
    const { distinctDishes } = await import("@/components/turn");
    const d = (dish_id: string, name: string) => ({ dish_id, name });
    expect(distinctDishes([d("1", "Pav Bhaji (Large)"), d("2", "Pav Bhaji (Special)"), d("3", "Pani Puri"), d("4", "pav bhaji")]).map((x) => x.dish_id)).toEqual(["1", "3"]);
  });
});
