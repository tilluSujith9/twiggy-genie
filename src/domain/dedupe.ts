/**
 * The dataset lists some dishes twice in one restaurant: same name, diet and allergens, another
 * price. People see them as one dish, so lists show it once, at the lower price. Both ids still work.
 */
export function onePerName<T extends { name: string; price: number }>(list: T[], place: (d: T) => string = () => ""): T[] {
  const best = new Map<string, T>();
  for (const d of list) {
    const k = place(d) + "|" + d.name.toLowerCase();
    const have = best.get(k);
    if (!have || d.price < have.price) best.set(k, d);
  }
  return list.filter((d) => best.get(place(d) + "|" + d.name.toLowerCase()) === d);
}
