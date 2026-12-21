import { describe, expect, it } from "vitest";
import { PHOTOS, photoFor, restaurantPhoto } from "@/components/photos";

const meat = new Set(PHOTOS.filter((p) => p.diet === "nonveg").map((p) => p.src));

describe("photoFor", () => {
  it("never shows a meat photo on a veg or egg dish", () => {
    for (const name of ["Veg Biryani", "Paneer Biryani", "Thali", "Fish-less Curry", "Hakka Noodles", "Egg Biryani"]) {
      for (const diet of ["veg", "egg"] as const) expect(meat.has(photoFor({ name, diet_type: diet }) ?? "")).toBe(false);
    }
  });
  it("matches by dish word", () => {
    expect(photoFor({ name: "Mysore Masala Dosa", diet_type: "veg" })).toMatch(/dosa/);
    expect(photoFor({ name: "Paneer Butter Masala", diet_type: "veg" })).toMatch(/paneer/);
    expect(photoFor({ name: "Pav Bhaji (Combo)", diet_type: "veg" })).toMatch(/pavbhaji/);
    expect(photoFor({ name: "Chicken Dum Biryani", diet_type: "nonveg" })).toMatch(/biryani/);
  });
  it("falls back to the cuisine, else nothing (the drawn plate)", () => {
    expect(photoFor({ name: "Chef's Special", diet_type: "veg", cuisine: "Healthy" })).toMatch(/salad/);
    expect(photoFor({ name: "Chef's Special", diet_type: "veg" })).toBeNull();
  });
  it("is stable for the same dish", () => {
    expect(photoFor({ name: "Veg Biryani", diet_type: "veg" })).toBe(photoFor({ name: "Veg Biryani", diet_type: "veg" }));
  });
});

describe("restaurantPhoto", () => {
  it("uses only vegetarian photos, since anyone may be looking", () => {
    for (const c of ["Biryani", "Seafood", "North Indian", "Chinese"]) expect(meat.has(restaurantPhoto(c, "R1") ?? "")).toBe(false);
  });
});
