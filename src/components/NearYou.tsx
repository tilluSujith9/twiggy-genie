"use client";
import { useEffect, useState } from "react";
import { FoodArt } from "./FoodArt";
import { restaurantPhoto } from "./photos";

export type Place = { restaurant_id: string; name: string; cuisines: string[]; rating: number; eta_minutes: number; is_open: boolean };

/** Open restaurants in the user's city, from the real dataset. Tapping one asks Genie about it. */
/** One per cuisine first, so the row shows the range; best rated within each. */
function pick(results: Place[]): Place[] {
  const open = results.filter((p) => p.is_open).sort((a, b) => b.rating - a.rating);
  const seen = new Set<string>();
  const varied = open.filter((p) => !seen.has(p.cuisines[0]) && seen.add(p.cuisines[0]));
  return [...varied, ...open.filter((p) => !varied.includes(p))].slice(0, 6);
}

/** The page renders the first list on the server, so it shows with the page; a city change fetches anew. */
export function NearYou({ onPick, initial }: { onPick: (text: string) => void; initial?: Place[] }) {
  const [places, setPlaces] = useState<Place[] | null>(initial ? pick(initial) : null);
  useEffect(() => {
    if (initial) return;
    fetch("/api/restaurants?limit=12")
      .then((r) => (r.ok ? r.json() : { results: [] }))
      .then((j: { results: Place[] }) => setPlaces(pick(j.results)))
      .catch(() => setPlaces([]));
  }, [initial]);
  if (!places?.length) return null;
  return (
    <section className="near" aria-label="Open near you">
      <h2>Open near you</h2>
      <ul>
        {places.map((p, i) => (
          <li key={p.restaurant_id} style={{ "--i": i } as React.CSSProperties}>
            <button type="button" onClick={() => onPick(`What's good at ${p.name}?`)}>
              {(() => {
                const src = restaurantPhoto(p.cuisines[0], p.restaurant_id);
                return src ? <img src={src} alt="" className="near-art near-photo" loading="lazy" /> : <FoodArt cuisine={p.cuisines[0]} size={72} className="near-art" />;
              })()}
              <span className="near-name">{p.name}</span>
              <span className="near-facts">
                <span>{p.cuisines[0]}</span> <span aria-label={`rated ${p.rating}`}>★ {p.rating}</span> <span>{p.eta_minutes} min</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
