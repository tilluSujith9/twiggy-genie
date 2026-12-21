import { describe, expect, it } from "vitest";
import { statusAt, timeline } from "@/domain/lifecycle";

const placedAt = new Date("2026-12-21T12:00:00Z");
const order = { placedAt, cancelledAt: null, maxPrepMinutes: 20, etaMinutes: 34 };
const at = (min: number) => new Date(placedAt.getTime() + min * 60000);

describe("statusAt", () => {
  it.each([
    [0, "PLACED"],
    [1, "ACCEPTED"],
    [2, "PREPARING"],
    [19.9, "PREPARING"],
    [20, "OUT_FOR_DELIVERY"],
    [34, "DELIVERED"],
  ] as const)("at %s min is %s", (min, status) => {
    expect(statusAt(order, at(min), 1)).toBe(status);
  });

  it("speeds up with SIM_SPEED", () => {
    expect(statusAt(order, at(34 / 30), 30)).toBe("DELIVERED");
  });

  it("is CANCELLED once cancelled", () => {
    expect(statusAt({ ...order, cancelledAt: at(1) }, at(10), 1)).toBe("CANCELLED");
  });

  it("stays ordered when prep is very short", () => {
    const quick = { ...order, maxPrepMinutes: 1, etaMinutes: 2 };
    expect(statusAt(quick, at(1.5), 1)).toBe("ACCEPTED");
    expect(timeline(quick, at(100), 1).map((t) => t.status)).toEqual(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);
  });
});
