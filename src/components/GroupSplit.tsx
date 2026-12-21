/** Each person's share of a group bill: their food plus their part of the delivery fee. */
export type Share = { name: string; food: number; delivery: number; total: number };

export function GroupSplit({ people }: { people: Share[] }) {
  const paying = people.filter((p) => p.total > 0);
  if (paying.length < 2) return null;
  return (
    <section className="split" aria-label="Split the bill">
      <h3>Split the bill</h3>
      <ul>
        {paying.map((p) => (
          <li key={p.name}>
            <span>{p.name}</span>
            <span className="split-sub">food ₹{p.food} + delivery ₹{p.delivery}</span>
            <strong>₹{p.total}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
