import { describe, expect, it } from "vitest";
import { asksForPlaces, readTurn } from "@/components/turn";

const dish = (dish_id: string, name: string, rating: number, price = 150) => ({ dish_id, name, price, rating, diet_type: "veg", jain: false, spice: 1, eta_minutes: 35 });
const place = (restaurant_id: string, name: string, cuisine: string, dishes: ReturnType<typeof dish>[], is_open = true) => ({ restaurant_id, name, cuisines: [cuisine], rating: 4.4, eta_minutes: 35, is_open, matching_dishes: dishes });
const search = (results: unknown[]) => ({ type: "dynamic-tool", toolName: "search_restaurants", state: "output-available", output: { structuredContent: { results } } });

describe("asking for restaurants", () => {
  it("recognises restaurant questions, typos included, but not 'place the order'", () => {
    for (const t of ["different restaraunt", "show me other restaurants", "any other place?", "somewhere else", "दूसरा रेस्टोरेंट"]) expect(asksForPlaces(t), t).toBe(true);
    for (const t of ["place the order", "yes, place it", "pav bhaji", "make it two"]) expect(asksForPlaces(t), t).toBe(false);
  });

  it("shows restaurant cards with their two best dishes instead of dish cards", () => {
    const results = [
      place("R1", "Royal Darbar 61", "North Indian", [dish("D1", "Pav Bhaji (Large)", 4.1), dish("D2", "Paneer Tikka", 4.8), dish("D3", "Dal Makhani", 4.6)]),
      place("R2", "Urban Co 37", "Street Food", [dish("D4", "Pav Bhaji", 4.2)]),
      place("R3", "Shut Shop 9", "Chinese", [dish("D5", "Noodles", 4.9)], false),
    ];
    const t = readTurn([search(results), { type: "text", text: "1. Royal Darbar 61, North Indian\n2. Urban Co 37, street food" }] as never, "different restaurant");
    expect(t.dishes).toEqual([]);
    expect(t.places.map((p) => [p.name, p.cuisines[0], p.picks.map((d) => d.dish_id)])).toEqual([
      ["Royal Darbar 61", "North Indian", ["D2", "D3"]],
      ["Urban Co 37", "Street Food", ["D4"]],
    ]);
    expect(t.places[0].picks[0].restaurant_name).toBe("Royal Darbar 61");
  });

  it("keeps dish cards for a dish request", () => {
    const t = readTurn([search([place("R2", "Urban Co 37", "Street Food", [dish("D4", "Pav Bhaji", 4.2)])])] as never, "pav bhaji");
    expect(t.places).toEqual([]);
    expect(t.dishes.map((d) => d.dish_id)).toEqual(["D4"]);
  });
});

describe("restaurant cards show what each place is known for", () => {
  it("puts the dish asked for first, then the place's best other dish", () => {
    const r = { ...place("R1", "Royal Darbar 61", "North Indian", [dish("D1", "Pav Bhaji (Large)", 4.1)]), known_for: [dish("D9", "Paneer Tikka", 4.9), dish("D8", "Dal Makhani", 4.7)] };
    const t = readTurn([search([r])] as never, "different restaurant");
    expect(t.places[0].picks.map((d) => d.dish_id)).toEqual(["D1", "D9"]);
  });
});
