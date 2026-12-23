/** Real dishes from the menu sliding past on the sign-in page: what Genie can bring you, at a glance. */
const DISHES = [
  "masala-dosa", "hyderabadi-chicken-biryani", "pav-bhaji", "paneer-butter-masala", "pani-puri", "gulab-jamun",
  "chole-bhature", "idli-sambar", "butter-chicken", "schezwan-fried-rice", "rasmalai", "chicken-kathi-roll",
  "dal-makhani", "medu-vada", "prawn-curry", "aloo-paratha",
];
const label = (slug: string) => slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

export function FoodParade() {
  // Two copies side by side, so the belt loops without a seam.
  const row = [...DISHES, ...DISHES];
  return (
    <div className="parade" aria-hidden="true">
      <ul className="parade-belt">
        {row.map((d, i) => (
          <li key={i} className="parade-dish" style={{ "--r": `${(i % 5) - 2}deg` } as React.CSSProperties}>
            <img src={`/food/dish/${d}.jpg`} alt="" loading={i < 8 ? "eager" : "lazy"} decoding="async" />
            <span>{label(d)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
