import { describe, expect, it } from "vitest";
import { cardState } from "@/components/turn";

const cart = { items: [{ dish_id: "D0018", quantity: 2 }] };

describe("what a dish card's button shows", () => {
  it("a dish on the bill shows its quantity, so it isn't added twice by mistake", () => {
    expect(cardState("D0018", cart, null)).toEqual({ kind: "qty", quantity: 2 });
  });
  it("a dish being added shows Adding until the bill has it", () => {
    expect(cardState("D0020", cart, "D0020")).toEqual({ kind: "adding" });
  });
  it("once the bill has it, the quantity wins over the pending add", () => {
    expect(cardState("D0018", cart, "D0018")).toEqual({ kind: "qty", quantity: 2 });
  });
  it("other dishes, and dishes taken back to zero, show Add", () => {
    expect(cardState("D0020", cart, null)).toEqual({ kind: "add" });
    expect(cardState("D0018", { items: [] }, null)).toEqual({ kind: "add" });
    expect(cardState("D0018", null, null)).toEqual({ kind: "add" });
  });
});
