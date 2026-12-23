"use client";
import { useEffect, useState } from "react";
import { DishCards } from "./TurnExtras";
import { distinctDishes, mealtime, type DishCard } from "./turn";
import { onePerName } from "@/domain/dedupe";

type Hit = { name: string; is_open: boolean; matching_dishes: Omit<DishCard, "restaurant_name">[] & { rating?: number }[] };

/** Start screen: four well-rated dishes that suit the hour, from open restaurants, each addable. */
export function TopPicks({ onAdd, onQty, cart }: { onAdd: (d: DishCard, from: Element | null) => void; onQty: (d: DishCard, q: number) => void; cart: { items: { dish_id: string; quantity: number }[] } }) {
  const hour = (new Date().getUTCHours() + 5.5) % 24;
  const { title, query } = mealtime(Math.floor(hour));
  const [dishes, setDishes] = useState<DishCard[] | null>(null);
  const [heading, setHeading] = useState(title);
  useEffect(() => {
    const load = (q: string) =>
      fetch(`/api/restaurants?${q ? `query=${encodeURIComponent(q)}&` : ""}limit=12`)
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((j: { results: Hit[] }) => {
          const all = j.results.filter((r) => r.is_open).flatMap((r) => r.matching_dishes.map((d) => ({ ...d, restaurant_name: r.name }) as DishCard & { rating?: number }));
          all.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
          return distinctDishes(onePerName(all)).slice(0, 4);
        });
    // Nothing for this hour's dish (or it's all closed): the best-rated dishes open right now.
    load(query)
      .then((found) => (found.length ? (setHeading(title), found) : (setHeading("Popular right now"), load(""))))
      .then(setDishes)
      .catch(() => setDishes([]));
  }, [query, title]);
  if (dishes === null) {
    return (
      <section className="picks picks-loading" aria-label="Loading dishes" aria-busy="true">
        <h2>{heading}</h2>
        <ul className="tiles">{[0, 1, 2, 3].map((i) => <li key={i} className="tile"><div className="tile-pic" /><div className="tile-body"><p /><p /></div></li>)}</ul>
      </section>
    );
  }
  if (!dishes.length) return null;
  return (
    <section className="picks" aria-label={heading}>
      <h2>{heading}</h2>
      <DishCards dishes={dishes} active cart={cart} onAdd={onAdd} onQty={onQty} />
    </section>
  );
}
