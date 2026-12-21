import { describe, expect, it } from "vitest";
import { artFor } from "@/components/dishArt";

describe("artFor", () => {
  it("picks the illustration from the dish name first", () => {
    expect(artFor({ name: "Paneer Biryani" }).id).toBe("biryani");
    expect(artFor({ name: "Veg Fried Rice" }).id).toBe("noodles");
    expect(artFor({ name: "Mysore Masala Dosa" }).id).toBe("dosa");
    expect(artFor({ name: "Pav Bhaji (Combo)" }).id).toBe("pavbhaji");
    expect(artFor({ name: "Gulab Jamun" }).id).toBe("sweets");
    expect(artFor({ name: "Masala Chai" }).id).toBe("chai");
    expect(artFor({ name: "Paneer Butter Masala" }).id).toBe("thali");
  });
  it("falls back to the restaurant's cuisine", () => {
    expect(artFor({ name: "Chef's Special", cuisine: "Healthy" }).id).toBe("salad");
    expect(artFor({ name: "Chef's Special", cuisine: "Chinese" }).id).toBe("noodles");
    expect(artFor({ name: "Chef's Special" }).id).toBe("thali");
  });
  it("never draws a fish for a dish that isn't non-veg", () => {
    expect(artFor({ name: "Fish Curry", diet_type: "nonveg" }).id).toBe("fish");
    expect(artFor({ name: "Veg Thali", cuisine: "Seafood", diet_type: "veg" }).id).not.toBe("fish");
    expect(artFor({ name: "Coastal Special", cuisine: "Seafood", diet_type: "veg" }).id).not.toBe("fish");
  });
  it("gives each illustration one of the three tile colours", () => {
    expect(["#FFCB57", "#A9DDF0", "#FFB59E"]).toContain(artFor({ name: "Masala Dosa" }).tile);
  });
});
