import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { claudeErrorText } from "@/agent/claude";

describe("what the chat says when Claude can't answer", () => {
  it("says the key is missing when no credentials are set, without the SDK's wording", () => {
    expect(claudeErrorText(new Anthropic.CredentialsError("Could not resolve authentication method."))).toBe("Genie's AI key is missing or not valid");
  });
});
