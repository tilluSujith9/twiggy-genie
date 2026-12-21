/** The dataset repeats dish names across sizes; show each name once, at its lowest price, cheapest first. */
export function uniqueMenu<T extends { name: string; price: number }>(dishes: T[]): T[] {
  const best = new Map<string, T>();
  for (const d of dishes) {
    const cur = best.get(d.name);
    if (!cur || d.price < cur.price) best.set(d.name, d);
  }
  return [...best.values()].sort((a, b) => a.price - b.price);
}
