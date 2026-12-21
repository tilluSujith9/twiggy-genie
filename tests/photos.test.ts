import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DISH_PHOTO_DIET, PHOTOS, photoFor, restaurantPhoto } from "@/components/photos";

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
    expect(photoFor({ name: "Pav Bhaji (Combo)", diet_type: "veg" })).toMatch(/pav-?bhaji/);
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

describe("every dish in the dataset has its own photo", () => {
  const dishes: { name: string; veg_type: "veg" | "egg" | "nonveg" }[] = JSON.parse(readFileSync("data/twiggy_v1/dishes.json", "utf8"));
  it("each of the 3,000 items, sizes and combos included, gets its dish's photo, and the file exists", () => {
    for (const d of dishes) {
      const src = photoFor({ name: d.name, diet_type: d.veg_type === "egg" ? "egg" : d.veg_type });
      const base = d.name.replace(/\s*\(.*?\)\s*/g, "").trim().toLowerCase().replace(/[^a-z]+/g, "-");
      expect(src, d.name).toBe(`/food/dish/${base}.jpg`);
      expect(existsSync(`public${src}`), src!).toBe(true);
    }
  });
  it("a veg or egg dish never gets a photo tagged as meat", () => {
    for (const [name, diet] of Object.entries(DISH_PHOTO_DIET)) if (diet === "nonveg") expect(dishes.filter((d) => d.name.startsWith(name)).every((d) => d.veg_type === "nonveg"), name).toBe(true);
  });
});

describe("ownPhoto", () => {
  it("gives a cart row its dish's photo, sizes included, and nothing for unknown names", async () => {
    const { ownPhoto } = await import("@/components/photos");
    expect(ownPhoto("Medu Vada (Large)")).toBe("/food/dish/medu-vada.jpg");
    expect(ownPhoto("Chef's Special")).toBeNull();
  });
});
