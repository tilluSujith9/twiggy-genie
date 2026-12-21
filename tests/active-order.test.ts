import { describe, expect, it } from "vitest";
import { activeOrder } from "@/components/orders";

const o = (order_id: string, status: string) => ({ order_id, status });

describe("activeOrder (the ticket keeps tracking after a reload)", () => {
  it("picks the newest order still on its way", () => {
    expect(activeOrder([o("b", "PREPARING"), o("a", "OUT_FOR_DELIVERY")])?.order_id).toBe("b");
  });
  it("skips delivered and cancelled orders", () => {
    expect(activeOrder([o("c", "DELIVERED"), o("b", "CANCELLED"), o("a", "PLACED")])?.order_id).toBe("a");
    expect(activeOrder([o("c", "DELIVERED")])).toBeNull();
    expect(activeOrder([])).toBeNull();
  });
});
