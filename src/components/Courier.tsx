"use client";
import { landingSpot } from "./landing";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ArtId } from "./dishArt";

type Trip = { art: ArtId; dishId: string; from: Element | null };

/**
 * The mini genie waits by the ask box. When a dish is added it flies to the dish's card, picks it up,
 * drops it on the dish's row in the bill (or the bill itself, if the row isn't there yet), and flies home.
 * Ported from the user's design; skipped entirely when the user prefers reduced motion.
 */
export function useCourier() {
  const homeRef = useRef<SVGSVGElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const trips = useRef<Trip[]>([]);
  const busy = useRef(false);
  const gone = useRef(false);
  const [carry, setCarry] = useState<ArtId | null>(null);
  const [away, setAway] = useState(false);

  useEffect(() => () => void (gone.current = true), []);

  const deliver = useCallback(async () => {
    const fly = flyRef.current;
    const home = homeRef.current;
    if (!fly || !home || !fly.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      trips.current = [];
      return;
    }
    if (busy.current) return;
    busy.current = true;
    const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
    type P = { x: number; y: number; k?: number };
    const spot = (el: Element): P => {
      const b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2 - 60, y: Math.max(4, Math.min(innerHeight - 150, b.top + b.height / 2 - 39)) };
    };
    const homeSpot = (): P => {
      const b = home.getBoundingClientRect();
      return { x: b.left - 35, y: b.top - 53, k: 0.6 };
    };
    const at = (p: P, turn = 0) => `translate(${p.x}px,${p.y}px) scale(${p.k ?? 1}) rotate(${turn}deg)`;
    let here = homeSpot();
    let last: Animation | undefined;
    const go = async (to: P, ms: number, lift: number) => {
      const lean = to.x >= here.x ? 10 : -10;
      const mid = { x: (here.x + to.x) / 2, y: Math.max(4, Math.min(here.y, to.y) - lift) };
      const run = fly.animate(
        [{ transform: at(here), opacity: 1 }, { transform: at(mid, lean), opacity: 1, offset: 0.5 }, { transform: at(to), opacity: 1 }],
        { duration: trips.current.length ? ms * 0.6 : ms, easing: "ease-in-out", fill: "forwards" },
      );
      last?.cancel();
      last = run;
      here = to;
      await run.finished;
    };
    try {
      setAway(true);
      while (trips.current.length && !gone.current) {
        const trip = trips.current.shift()!;
        if (trip.from?.isConnected) await go(spot(trip.from), 450, 20);
        setCarry(trip.art);
        await pause(90);
        const row = document.querySelector(`.bill-paper [data-line="${trip.dishId}"]`);
        const target = landingSpot(document.querySelector(".bill-paper"), document.querySelector(".bill-bar"), trip.dishId);
        if (target) await go(spot(target), 950, 70);
        setCarry(null);
        row?.animate([{ background: "#FFD25E", transform: "scale(1.05)" }, { background: "transparent", transform: "none" }], { duration: 600, easing: "ease-out" });
        await pause(120);
      }
      if (!gone.current) await go(homeSpot(), 700, 30);
    } catch {
      /* the flight was interrupted */
    }
    busy.current = false;
    if (gone.current) return;
    setAway(false);
    setCarry(null);
    await pause(40);
    if (trips.current.length) return void deliver();
    last?.cancel();
  }, []);

  const send = useCallback(
    (trip: Trip) => {
      trips.current.push(trip);
      void deliver();
    },
    [deliver],
  );

  return { homeRef, flyRef, carry, away, send };
}

/** The flying mini genie; sits outside the layout, above everything. */
export function CourierFlyer({ flyRef, carry }: { flyRef: React.RefObject<HTMLDivElement | null>; carry: ArtId | null }) {
  return (
    <div ref={flyRef} className="courier" aria-hidden="true">
      <svg viewBox="0 0 200 250" width="120" height="150">
        <use href="#ga-mini" width="200" height="250" />
        {carry && <use href={`#ga-${carry}`} x="35" y="2" width="130" height="130" />}
      </svg>
    </div>
  );
}
