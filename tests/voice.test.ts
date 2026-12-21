import { describe, expect, it } from "vitest";
import { withSpeech } from "@/components/speech";

describe("withSpeech", () => {
  it("puts what was said into the box after anything already typed", () => {
    expect(withSpeech("", ["biryani please"])).toBe("biryani please");
    expect(withSpeech("I want", [" paneer biryani", " and a lassi"])).toBe("I want paneer biryani and a lassi");
  });
  it("leaves the typed text alone when nothing was heard", () => {
    expect(withSpeech("dosa", [])).toBe("dosa");
  });
});
