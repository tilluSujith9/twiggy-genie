// Everyday words people use for food, mapped to words that appear in dish, cuisine and restaurant
// names. Only widens free-text matching; diet, allergen and price filters stay exact.
const SYNONYMS: Record<string, string[]> = {
  sweet: ["dessert", "mithai", "jamun", "rasmalai", "katli", "kheer", "halwa", "cake", "brownie", "pastry", "meetha", "basundi", "mysore pak"],
  meetha: ["dessert", "mithai", "jamun", "rasmalai", "katli", "kheer", "cake", "brownie"],
  mithai: ["dessert", "jamun", "rasmalai", "katli", "kheer", "barfi", "ladoo", "mysore pak", "sweet"],
  dessert: ["cake", "brownie", "pastry", "jamun", "rasmalai", "kheer", "tiramisu", "custard", "sticky rice"],
  noodle: ["hakka", "chowmein", "chow mein", "pad thai", "ramen"],
  noodles: ["hakka", "chowmein", "chow mein", "pad thai", "ramen"],
  chowmein: ["hakka noodles", "noodles"],
  momo: ["momos", "dumpling"],
  chinese: ["indo-chinese", "hakka", "manchurian", "schezwan", "chilli"],
  tiffin: ["dosa", "idli", "vada", "upma", "pesarattu", "south indian"],
  breakfast: ["dosa", "idli", "vada", "upma", "poha", "paratha", "thepla", "dhokla", "south indian"],
  dosa: ["pesarattu"],
  fish: ["surmai", "bombil", "seafood", "pomfret", "fish curry"],
  seafood: ["prawn", "crab", "lobster", "fish", "surmai", "bombil"],
  "street food": ["chaat", "pav", "puri", "vada pav", "bhel"],
  chaat: ["puri", "bhel", "pav", "tikki"],
  kebab: ["kebabs", "tikka", "seekh", "galouti"],
  kabab: ["kebab", "tikka", "seekh"],
  rice: ["biryani", "pulao", "fried rice", "khichdi", "rice bath", "bisi bele"],
  biryani: ["pulao", "dum"],
  curry: ["masala", "korma", "makhani", "kadai", "curry"],
  bread: ["naan", "roti", "kulcha", "paratha", "bhature", "pav", "thepla"],
  roti: ["naan", "kulcha", "paratha", "tandoori roti"],
  pizza: ["margherita", "farmhouse", "pepperoni"],
  pasta: ["arrabbiata", "alfredo"],
  drink: ["lassi", "chaas", "coffee", "sherbet", "sol kadhi"],
  coffee: ["filter coffee", "cold coffee"],
  thali: ["meal", "thali"],
  light: ["idli", "khichdi", "curd rice", "soup", "dhokla", "salad"],
  lighter: ["idli", "khichdi", "curd rice", "soup", "dhokla"],
  healthy: ["khichdi", "idli", "dal", "salad", "steamed"],
  roll: ["rolls", "wrap", "kathi"],
  wrap: ["roll", "kathi"],
};

/** Query terms plus their everyday synonyms. */
export function expandTerms(words: string[], phrase = ""): string[] {
  const out = new Set(words);
  const p = phrase.toLowerCase();
  for (const [key, extra] of Object.entries(SYNONYMS)) {
    if (words.includes(key) || (key.includes(" ") && p.includes(key))) extra.forEach((t) => out.add(t));
  }
  return [...out];
}
