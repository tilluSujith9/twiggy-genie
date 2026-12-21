// Food photos from Unsplash (free under the Unsplash License; credits in public/food/CREDITS.md),
// stored in the repo so the demo works offline. Each is tagged with the diet it shows:
// a meat photo only ever appears on a non-veg dish.
type Diet = "veg" | "egg" | "nonveg";
export type Photo = { src: string; diet: Diet; words: string[]; cuisine: string };

const p = (file: string, diet: Diet, cuisine: string, words: string[]): Photo => ({ src: `/food/${file}.jpg`, diet, cuisine, words });

export const PHOTOS: Photo[] = [
  p("vegbiryani-1", "veg", "Biryani", ["biryani", "pulao", "rice"]),
  p("vegbiryani-2", "veg", "Biryani", ["biryani", "pulao", "rice"]),
  p("biryani-1", "nonveg", "Biryani", ["biryani"]),
  p("dosa-1", "veg", "South Indian", ["dosa"]),
  p("dosa-2", "veg", "South Indian", ["dosa", "uttapam"]),
  p("idli-1", "veg", "South Indian", ["idli", "vada", "sambar", "upma"]),
  p("thali-1", "veg", "North Indian", ["thali", "dal", "roti", "rajma"]),
  p("thali-2", "veg", "North Indian", ["thali", "chole", "chana", "rice"]),
  p("thali-3", "nonveg", "North Indian", ["thali"]),
  p("paneer-1", "veg", "North Indian", ["paneer", "kofta", "butter masala", "korma"]),
  p("paneer-2", "veg", "North Indian", ["paneer", "makhani", "malai"]),
  p("noodles-1", "nonveg", "Chinese", ["noodles", "chow", "hakka"]),
  p("noodles-2", "nonveg", "Chinese", ["noodles", "ramen"]),
  p("pavbhaji-1", "veg", "Street Food", ["pav bhaji", "bhaji", "pav"]),
  p("vadapav-1", "veg", "Street Food", ["vada pav", "pakora", "bajji", "bhajji", "samosa", "kachori"]),
  p("poori-1", "veg", "Street Food", ["poori", "puri", "bhature", "aloo"]),
  p("sweets-1", "veg", "Desserts", ["jamun", "sweet", "mithai"]),
  p("sweets-2", "veg", "Desserts", ["jamun", "rasgulla", "dessert", "sweet"]),
  p("fish-1", "nonveg", "Seafood", ["fish", "fry", "seafood"]),
  p("fish-2", "nonveg", "Seafood", ["fish", "curry", "moilee"]),
  p("salad-1", "veg", "Healthy", ["salad", "bowl", "healthy"]),
  p("salad-2", "veg", "Healthy", ["salad", "bowl", "quinoa", "sprout"]),
];

/**
 * One photo per dish in the dataset (public/food/dish/), keyed by its name without the size or
 * combo, with the diet the photo shows. Credits in public/food/CREDITS.md.
 */
export const DISH_PHOTO_DIET: Record<string, Diet> = {
  "Aloo Paratha": "veg",
  "Bhel Puri": "veg",
  "Butter Chicken": "nonveg",
  "Chettinad Chicken": "nonveg",
  "Chicken Kathi Roll": "nonveg",
  "Chilli Paneer": "veg",
  "Chocolate Brownie": "egg",
  "Chole Bhature": "veg",
  "Crab Masala": "nonveg",
  "Dabeli": "veg",
  "Dal Makhani": "veg",
  "Egg Biryani": "egg",
  "Egg Fried Rice": "egg",
  "Fish Fry": "nonveg",
  "Fruit Custard": "veg",
  "Grilled Chicken Bowl": "nonveg",
  "Gulab Jamun": "veg",
  "Hyderabadi Chicken Biryani": "nonveg",
  "Idli Sambar": "veg",
  "Jeera Rice": "veg",
  "Kadai Paneer": "veg",
  "Kung Pao Chicken": "nonveg",
  "Lemon Rice": "veg",
  "Masala Dosa": "veg",
  "Medu Vada": "veg",
  "Millet Khichdi": "veg",
  "Mutton Biryani": "nonveg",
  "Mysore Masala Dosa": "veg",
  "Paneer Biryani": "veg",
  "Paneer Butter Masala": "veg",
  "Paneer Tikka Salad": "veg",
  "Pani Puri": "veg",
  "Pav Bhaji": "veg",
  "Peanut Chikki": "veg",
  "Prawn Curry": "nonveg",
  "Quinoa Salad": "veg",
  "Rasmalai": "veg",
  "Rava Upma": "veg",
  "Rogan Josh": "nonveg",
  "Schezwan Fried Rice": "veg",
  "Sprouts Chaat": "veg",
  "Vada Pav": "veg",
  "Veg Dum Biryani": "veg",
  "Veg Hakka Noodles": "veg",
  "Veg Manchurian": "veg",
  "Veg Thali": "veg",
};
const baseName = (name: string) => name.replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();
const fileFor = (name: string) => `/food/dish/${name.toLowerCase().replace(/[^a-z]+/g, "-")}.jpg`;

const allowed = (photo: Diet, dish: Diet) => photo === "veg" || (photo === "egg" && dish !== "veg") || (photo === "nonveg" && dish === "nonveg");
const pick = (list: Photo[], key: string) => (list.length ? list[[...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length].src : null);

/** A photo for a dish: by dish word first, then cuisine; null means "use the drawn plate". */
export function photoFor(dish: { name: string; diet_type: Diet; cuisine?: string }): string | null {
  // The dish's own photo, when it is one of the dataset's dishes and safe for this diet.
  const own = baseName(dish.name);
  const ownDiet = DISH_PHOTO_DIET[own];
  if (ownDiet && allowed(ownDiet, dish.diet_type)) return fileFor(own);
  const n = dish.name.toLowerCase();
  const safe = PHOTOS.filter((ph) => allowed(ph.diet, dish.diet_type));
  // Longest matching word wins ("pav bhaji" over "pav"), so the photo is as specific as it can be.
  let best = 0;
  let byWord: Photo[] = [];
  for (const ph of safe) {
    const len = Math.max(0, ...ph.words.filter((w) => n.includes(w)).map((w) => w.length));
    if (len > best) [best, byWord] = [len, [ph]];
    else if (len && len === best) byWord.push(ph);
  }
  if (byWord.length) return pick(byWord, dish.name);
  return pick(safe.filter((ph) => ph.cuisine === dish.cuisine), dish.name);
}

/** A dish's own photo by name, for rows already in a cart (so already safe for this user). */
export function ownPhoto(name: string): string | null {
  const own = baseName(name);
  return DISH_PHOTO_DIET[own] ? fileFor(own) : null;
}

/** A restaurant's photo by cuisine; vegetarian photos only, since anyone may be looking. */
export function restaurantPhoto(cuisine: string, id: string): string | null {
  return pick(PHOTOS.filter((ph) => ph.diet === "veg" && ph.cuisine === cuisine), id);
}
