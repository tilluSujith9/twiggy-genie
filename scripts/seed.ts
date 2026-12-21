import { getDb } from "@/db/client";
import { seed } from "@/seed/seed";

const dir = process.env.SEED_DIR ?? "data/twiggy_v1";
const result = await seed(await getDb(), dir);
console.log(`seeded ${result.restaurants} restaurants and ${result.dishes} dishes from ${dir}`);
process.exit(0);
