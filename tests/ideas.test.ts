import { describe, expect, it } from "vitest";
import { ideasFor } from "@/components/turn";

const at = (hhmm: string) => new Date(`2026-12-21T${hhmm}:00+05:30`);

describe("starter suggestions follow the time of day in India", () => {
  it("breakfast before 11", () => expect(ideasFor(at("08:30"))[0]).toBe("Idli or dosa for breakfast"));
  it("lunch until 4", () => expect(ideasFor(at("13:00"))[0]).toBe("A filling thali for lunch"));
  it("an evening snack until 7", () => expect(ideasFor(at("17:30"))[0]).toBe("An evening snack under ₹200"));
  it("dinner until 11", () => expect(ideasFor(at("20:45"))[0]).toBe("Biryani for dinner"));
  it("something light late at night", () => expect(ideasFor(at("00:30"))[0]).toBe("Something light, it's late"));
  it("always offers a surprise and something sweet", () => {
    for (const t of ["08:30", "13:00", "17:30", "20:45", "00:30"]) {
      expect(ideasFor(at(t))).toContain("Surprise me");
      expect(ideasFor(at(t))).toContain("Kuch meetha chahiye");
    }
  });
});
