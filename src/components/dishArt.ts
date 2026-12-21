// Which of the flat illustrations (GenieArt.tsx) stands for a dish, and its tile colour.
export type ArtId = "biryani" | "dosa" | "noodles" | "chai" | "thali" | "fish" | "sweets" | "salad" | "pavbhaji";
export type Art = { id: ArtId; tile: string };

const YELLOW = "#FFCB57";
const BLUE = "#A9DDF0";
const PEACH = "#FFB59E";
const TILE: Record<ArtId, string> = { biryani: YELLOW, dosa: YELLOW, pavbhaji: YELLOW, noodles: BLUE, fish: BLUE, salad: BLUE, chai: PEACH, thali: PEACH, sweets: PEACH };

// Checked in order, so "fried rice" is noodles before "rice" can make it biryani.
const BY_NAME: [ArtId, RegExp][] = [
  ["chai", /\b(chai|tea|coffee|lassi)\b/],
  ["biryani", /\b(biryani|biriyani|pulao|pulav)\b/],
  ["noodles", /\b(noodles?|hakka|chow ?mein|manchurian|fried rice|momos?|schezwan)\b/],
  ["dosa", /\b(dosa|idli|vada|uttapam|upma|sambar|appam|pongal)\b/],
  ["pavbhaji", /\b(pav|bhaji|chaat|puri|samosa|kachori|roll|frankie|pakora|bajji)\b/],
  ["fish", /\b(fish|prawns?|crab|seafood|meen|pomfret|surmai|squid)\b/],
  ["sweets", /\b(jamun|halwa|kheer|rasgulla|rasmalai|sweet|ice cream|kulfi|payasam|ladoo|laddu|cake|brownie|jalebi|mithai)\b/],
  ["salad", /\b(salad|bowl|quinoa|sprouts?|smoothie|oats|wrap)\b/],
  ["thali", /\b(thali|paneer|dal|roti|naan|curry|kofta|chole|rajma|kadai|korma|tikka)\b/],
  ["biryani", /\brice\b/],
];
const BY_CUISINE: Record<string, ArtId> = {
  "South Indian": "dosa",
  Chinese: "noodles",
  Biryani: "biryani",
  "Street Food": "pavbhaji",
  Healthy: "salad",
  Desserts: "sweets",
  "North Indian": "thali",
  Seafood: "fish",
};

export function artFor(dish: { name: string; cuisine?: string; diet_type?: "veg" | "egg" | "nonveg" }): Art {
  const n = dish.name.toLowerCase();
  let id: ArtId = BY_NAME.find(([, re]) => re.test(n))?.[0] ?? BY_CUISINE[dish.cuisine ?? ""] ?? "thali";
  if (id === "fish" && dish.diet_type !== "nonveg") id = "thali"; // a fish is never drawn for a veg or egg dish
  return { id, tile: TILE[id] };
}
