"use client";

import { use, useCallback, useEffect, useState } from "react";
import { ArtDefs, DishArt } from "@/components/GenieArt";
import { DishCards } from "@/components/TurnExtras";
import { artFor } from "@/components/dishArt";
import type { DishCard } from "@/components/turn";
import { uniqueMenu } from "@/components/groupMenu";
import { ownPhoto } from "@/components/photos";
import { GroupSplit, type Share } from "@/components/GroupSplit";

type View = {
  host: string;
  expires_at: string;
  open: boolean;
  restaurant: { restaurant_id: string; name: string } | null;
  menu: Omit<DishCard, "restaurant_name">[];
  cart: { items: { dish_id: string; name: string; quantity: number; line_total: number }[]; total: number };
  added: { name: string; dish: string; quantity: number }[];
  people: Share[];
  order: { order_id: string; status: string; total: number; eta_minutes: number; items: { dish_id: string; name: string; quantity: number; price: number }[] } | null;
};

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const STEP_NAME: Record<string, string> = { PLACED: "Order placed", ACCEPTED: "Restaurant accepted", PREPARING: "Being prepared", OUT_FOR_DELIVERY: "On the way", DELIVERED: "Delivered", CANCELLED: "Cancelled" };

const NAME_KEY = "twiggy-group-name";

/** The page a friend opens from the host's link: pick dishes, they land on the host's bill. */
export default function GroupPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [view, setView] = useState<View | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/group/${encodeURIComponent(code)}`);
    const body = await res.json();
    if (!res.ok) return setProblem(body.error?.message ?? "This group link doesn't work.");
    setView(body);
  }, [code]);

  useEffect(() => {
    setName(localStorage.getItem(NAME_KEY) ?? "");
    load();
    // The host and other friends keep changing the bill; stay in step with them.
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function add(d: DishCard) {
    if (!name.trim()) return setNote("Add your name first, so your friend knows what's yours.");
    setBusy(true);
    setNote(null);
    localStorage.setItem(NAME_KEY, name.trim());
    const res = await fetch(`/api/group/${encodeURIComponent(code)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, dish_id: d.dish_id, quantity: 1 }),
    });
    const body = await res.json();
    setBusy(false);
    if (!res.ok) return setNote(body.error?.message ?? "That didn't go through. Try again.");
    setView(body);
    setNote(`Added ${d.name} to ${body.host}'s bill.`);
  }

  if (problem)
    return (
      <main className="gapp group">
        <h1 className="group-title">Group order</h1>
        <p className="group-problem">{problem}</p>
      </main>
    );
  if (!view) return <main className="gapp group" aria-busy="true" />;

  // The server decides (its clock is the one that counts), not this device.
  const expired = !view.open;
  if (view.order) {
    const o = view.order;
    const at = STEPS.indexOf(o.status);
    return (
      <main className="gapp group">
        <ArtDefs />
        <header className="group-head">
          <h1 className="group-title">{view.host} placed the order</h1>
          <p>From {view.restaurant?.name}, arriving in about {o.eta_minutes} min. This page follows it live.</p>
        </header>
        <aside className="bill group-placed" aria-label="The order">
          <div className="bill-top" />
          <div className="bill-paper">
            <p className="stamp">{STEP_NAME[o.status] ?? o.status}</p>
            <ol className="track">
              {STEPS.map((st, i) => (
                <li key={st} className={o.status === "CANCELLED" ? "" : i < at ? "done" : i === at ? "now" : ""}>
                  <span>{STEP_NAME[st]}</span>
                </li>
              ))}
            </ol>
            <div className="bill-rule" />
            <ul className="bill-lines">
              {o.items.map((i) => (
                <li key={i.dish_id} className="bill-line">
                  {ownPhoto(i.name) ? <img className="bill-pic" src={ownPhoto(i.name)!} alt="" width={46} height={46} /> : <DishArt id={artFor({ name: i.name }).id} size={46} />}
                  <span className="bill-name">{i.quantity} × {i.name}</span>
                  <span className="bill-amt">₹{i.price * i.quantity}</span>
                </li>
              ))}
            </ul>
            <div className="bill-total"><span>Total</span><strong>₹{o.total}</strong></div>
            <GroupSplit people={view.people} />
          </div>
          <div className="bill-edge" />
        </aside>
      </main>
    );
  }

  const count = view.cart.items.reduce((n, i) => n + i.quantity, 0);
  const menu: DishCard[] = uniqueMenu(view.menu).map((d) => ({ ...d, restaurant_name: view.restaurant?.name ?? "" }));

  return (
    <main className="gapp group">
      <ArtDefs />
      <header className="group-head">
        <h1 className="group-title">Order with {view.host}</h1>
        <p>
          {view.restaurant
            ? `Pick what you'd like from ${view.restaurant.name}. It goes on ${view.host}'s bill, and ${view.host} places the order.`
            : `${view.host} hasn't picked a restaurant yet. This page updates as soon as they do.`}
        </p>
      </header>

      {view.cart.items.length > 0 && (
        <a className="group-peek" href="#group-bill">
          {view.host}&apos;s bill: {count} {count === 1 ? "item" : "items"}, ₹{view.cart.items.reduce((s, i) => s + i.line_total, 0)}
        </a>
      )}
      <div className="gapp-main">
        <section className="group-menu" aria-label="Menu">
          <label className="group-name">
            Your name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="So they know it's yours" autoComplete="given-name" />
          </label>
          {expired ? (
            <p className="group-problem">This link has expired. Ask {view.host} for a new one.</p>
          ) : (
            <>
              {note && (
                <p className="group-note" role="status">
                  {note}
                </p>
              )}
              {view.restaurant && <p className="group-fit">Only dishes that fit {view.host}&apos;s diet and allergies are shown.</p>}
              <DishCards dishes={menu} onAdd={(d) => !busy && add(d)} active={!busy} />
            </>
          )}
        </section>

        <aside id="group-bill" className="bill" aria-label={`${view.host}'s bill`}>
          <div className="bill-top" />
          <div className="bill-paper">
            <div className="bill-head">
              <h2>The bill</h2>
              <span>{view.restaurant?.name ?? ""}</span>
            </div>
            <div className="bill-rule" />
            {view.cart.items.length ? (
              <ul className="bill-lines">
                {view.cart.items.map((i) => (
                  <li key={i.dish_id} className="bill-line">
                    {ownPhoto(i.name) ? <img className="bill-pic" src={ownPhoto(i.name)!} alt="" width={46} height={46} /> : <DishArt id={artFor({ name: i.name }).id} size={46} />}
                    <span className="bill-name">
                      {i.quantity} × {i.name}
                    </span>
                    <span className="bill-amt">₹{i.line_total}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="bill-empty">Nothing yet.</p>
            )}
            {view.added.length > 0 && (
              <>
                <div className="bill-rule" />
                <h3 className="group-who">Added by friends</h3>
                <ul className="group-added">
                  {view.added.map((a, i) => (
                    <li key={i}>
                      <strong>{a.name}</strong> added {a.quantity} × {a.dish}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="bill-total">
              <span>Food so far</span>
              <strong>₹{view.cart.items.reduce((s, i) => s + i.line_total, 0)}</strong>
            </div>
            <GroupSplit people={view.people} />
            <p className="bill-note">{view.host} checks the total and places the order.</p>
          </div>
          <div className="bill-edge" />
        </aside>
      </div>
    </main>
  );
}
