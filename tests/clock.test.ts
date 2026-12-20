import { afterEach, describe, expect, it } from "vitest";
import { now, setNow } from "@/lib/clock";

afterEach(() => {
  delete process.env.DEMO_IST_TIME;
  setNow(null);
});

describe("clock", () => {
  it("uses real time by default", () => {
    expect(Math.abs(now().getTime() - Date.now())).toBeLessThan(1000);
  });

  it("starts at DEMO_IST_TIME and keeps moving", async () => {
    process.env.DEMO_IST_TIME = "13:00";
    const a = now();
    const istMinutes = (a.getUTCHours() * 60 + a.getUTCMinutes() + 330) % 1440;
    expect(istMinutes).toBe(13 * 60);
    await new Promise((r) => setTimeout(r, 30));
    expect(now().getTime()).toBeGreaterThan(a.getTime());
  });

  it("a pinned test time wins", () => {
    process.env.DEMO_IST_TIME = "13:00";
    const d = new Date("2026-01-01T00:00:00Z");
    setNow(d);
    expect(now()).toBe(d);
  });
});
