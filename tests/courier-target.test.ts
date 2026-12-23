import { describe, expect, it } from "vitest";
import { landingSpot } from "@/components/landing";

const box = (w: number, h: number, children: Record<string, unknown> = {}) => ({
  getBoundingClientRect: () => ({ left: 10, top: 20, width: w, height: h }),
  querySelector: (sel: string) => children[sel] ?? null,
});

describe("where the courier genie drops a dish", () => {
  it("lands on the dish's row when the bill is on screen", () => {
    const icon = box(40, 40);
    const row = box(300, 60, { svg: icon });
    const bill = box(400, 500, { '[data-line="D1"]': row });
    expect(landingSpot(bill as never, box(300, 50) as never, "D1")).toBe(icon);
  });

  it("lands on the bill itself before the dish's row exists", () => {
    const bill = box(400, 500);
    expect(landingSpot(bill as never, null, "D1")).toBe(bill);
  });

  it("lands on the phone's bill bar when the bill is hidden", () => {
    const bar = box(360, 50);
    expect(landingSpot(box(0, 0) as never, bar as never, "D1")).toBe(bar);
  });

  it("has nowhere to land when neither is visible", () => {
    expect(landingSpot(box(0, 0) as never, null, "D1")).toBeNull();
  });
});
