"use client";
import { useEffect, useState } from "react";
import { artFor } from "./dishArt";
import { cuisineOfDish } from "./FoodArt";
import { DishArt } from "./GenieArt";
import { photoFor, restaurantPhoto } from "./photos";
import { cardState, orderStage, STAGE_STEPS, type Block, type DishCard, type PlaceCard, type Preview } from "./turn";

const MAX_PER_DISH = 20;
type CartLines = { items: { dish_id: string; quantity: number }[] } | null;

const SPICE = ["Not spicy", "Mild", "Medium", "Spicy", "Hot", "Very hot"];

/** India's food marks: green square with a dot (veg), brown triangle (non-veg), yellow for egg. */
function DietMark({ diet }: { diet: DishCard["diet_type"] }) {
  const label = diet === "veg" ? "Vegetarian" : diet === "egg" ? "Contains egg" : "Non-vegetarian";
  return (
    <svg className={`mark mark-${diet}`} viewBox="0 0 16 16" width="16" height="16" role="img" aria-label={label}>
      <rect x="1" y="1" width="14" height="14" rx="2" fill="none" strokeWidth="1.6" />
      {diet === "nonveg" ? <path d="M8 4.2 12 11.5H4Z" /> : <circle cx="8" cy="8" r="3.4" />}
    </svg>
  );
}

/** Cards lean a little toward a mouse pointer (not touch): the card under it answers the hand. */
function tilt(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const card = (e.target as Element).closest<HTMLElement>(".tile");
  e.currentTarget.querySelectorAll<HTMLElement>(".tile.is-tilted").forEach((t) => t !== card && untiltOne(t));
  if (!card) return;
  const b = card.getBoundingClientRect();
  card.classList.add("is-tilted");
  card.style.setProperty("--ry", `${((e.clientX - b.left) / b.width - 0.5) * 8}deg`);
  card.style.setProperty("--rx", `${(0.5 - (e.clientY - b.top) / b.height) * 8}deg`);
}
const untiltOne = (t: HTMLElement) => (t.classList.remove("is-tilted"), t.style.removeProperty("--rx"), t.style.removeProperty("--ry"));
function untilt(e: React.PointerEvent<HTMLElement>) {
  e.currentTarget.querySelectorAll<HTMLElement>(".tile.is-tilted").forEach(untiltOne);
}

/** Dish cards. With a cart and onQty, a dish already on the bill shows "− 2 +" instead of Add. */
export function DishCards({ dishes, onAdd, active, cart = null, pending = null, onQty }: { dishes: DishCard[]; onAdd: (d: DishCard, from: Element | null) => void; active: boolean; cart?: CartLines; pending?: string | null; onQty?: (d: DishCard, quantity: number) => void }) {
  if (!dishes.length) return null;
  return (
    <ul className="tiles" aria-label="Suggested dishes" onPointerMove={tilt} onPointerLeave={untilt}>
      {dishes.map((d, i) => {
        const cuisine = cuisineOfDish(d.name);
        const art = artFor({ name: d.name, cuisine, diet_type: d.diet_type });
        const photo = photoFor({ name: d.name, diet_type: d.diet_type, cuisine });
        return (
          <li key={d.dish_id} className="tile" style={{ "--i": i } as React.CSSProperties}>
            <div className="tile-pic" style={{ background: art.tile }}>
              {photo ? <img src={photo} alt="" loading="lazy" /> : <DishArt id={art.id} size={120} />}
            </div>
            <div className="tile-body">
              <p className="tile-name">{d.name}</p>
              <p className="tile-facts">
                <DietMark diet={d.diet_type} /> {d.jain ? "Jain, " : ""}{SPICE[d.spice].toLowerCase()}, {d.eta_minutes} min
              </p>
              <p className="tile-from">{d.restaurant_name}</p>
              {(() => {
                const state = onQty ? cardState(d.dish_id, cart, pending) : { kind: "add" as const };
                if (state.kind === "qty") {
                  return (
                    <div className="tile-qty" role="group" aria-label={`${d.name} on your bill`}>
                      <button type="button" onClick={() => onQty!(d, state.quantity - 1)} aria-label={state.quantity > 1 ? `One less ${d.name}` : `Remove ${d.name}`}>−</button>
                      <span aria-live="polite" key={state.quantity} className="bump">{state.quantity}</span>
                      <button type="button" onClick={() => onQty!(d, state.quantity + 1)} disabled={state.quantity >= MAX_PER_DISH} aria-label={`One more ${d.name}`} title={state.quantity >= MAX_PER_DISH ? `Up to ${MAX_PER_DISH} per dish` : undefined}>+</button>
                    </div>
                  );
                }
                if (state.kind === "adding") {
                  return <button type="button" className="tile-adding" disabled><span>Adding…</span><span>₹{d.price}</span></button>;
                }
                return null;
              })() ?? (active ? (
                <button type="button" onClick={(e) => onAdd(d, e.currentTarget.closest(".tile")?.querySelector(".tile-pic") ?? null)} aria-label={`Add ${d.name}, ₹${d.price}`}>
                  <span>Add</span><span>₹{d.price}</span>
                </button>
              ) : (
                <p className="tile-price">₹{d.price}</p>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Restaurants Genie offers: what they cook, how fast, and the dishes worth trying, each addable. */
export function PlaceCards({ places, onAdd, onQty, onMenu, active, cart = null }: { places: PlaceCard[]; onAdd: (d: DishCard, from: Element | null) => void; onQty: (d: DishCard, quantity: number) => void; onMenu: (p: PlaceCard) => void; active: boolean; cart?: CartLines }) {
  if (!places.length) return null;
  return (
    <ul className="places" aria-label="Suggested restaurants">
      {places.map((p, i) => {
        const photo = restaurantPhoto(p.cuisines[0], p.restaurant_id);
        return (
          <li key={p.restaurant_id} className="place" style={{ "--i": i } as React.CSSProperties}>
            <div className="place-head">
              {photo ? <img src={photo} alt="" className="place-pic" loading="lazy" /> : <span className="place-pic" aria-hidden="true" />}
              <div>
                <p className="place-name">{p.name}</p>
                <p className="place-facts">{p.cuisines.join(", ")} · ★ {p.rating.toFixed(1)} · {p.eta_minutes} min</p>
              </div>
            </div>
            {p.picks.length > 0 && (
              <>
                <p className="place-good">Good here</p>
                <ul className="place-picks">
                  {p.picks.map((d) => {
                    const state = cardState(d.dish_id, cart, null);
                    return (
                      <li key={d.dish_id}>
                        <DietMark diet={d.diet_type} />
                        <span className="pick-name">{d.name}</span>
                        {state.kind === "qty" ? (
                          <span className="pick-qty" role="group" aria-label={`${d.name} on your bill`}>
                            <button type="button" onClick={() => onQty(d, state.quantity - 1)} aria-label={state.quantity > 1 ? `One less ${d.name}` : `Remove ${d.name}`}>−</button>
                            <span key={state.quantity} className="bump">{state.quantity}</span>
                            <button type="button" onClick={() => onQty(d, state.quantity + 1)} disabled={state.quantity >= MAX_PER_DISH} aria-label={`One more ${d.name}`}>+</button>
                          </span>
                        ) : active ? (
                          <button type="button" className="pick-add" onClick={(e) => onAdd(d, e.currentTarget.closest(".place")?.querySelector(".place-pic") ?? null)} aria-label={`Add ${d.name}, ₹${d.price}`}>
                            Add ₹{d.price}
                          </button>
                        ) : (
                          <span className="pick-price">₹{d.price}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {active && <button type="button" className="place-menu" onClick={() => onMenu(p)}>See the menu</button>}
          </li>
        );
      })}
    </ul>
  );
}

/** The placed order, in the chat: where it is, when it arrives, and a way to cancel while that's possible. */
const CONFETTI = ["#FFD25E", "#E2553D", "#FF8A65", "#3FA06A", "#F5A623", "#E85D75"];

export function OrderCard({ order, onCancel, celebrate = false }: { celebrate?: boolean; order: { order_id: string; status: string; restaurant_name: string; total: number; estimated_delivery_at: string; can_cancel?: boolean }; onCancel?: () => void }) {
  const stage = orderStage(order.status);
  // One burst when a newly placed order first appears, whatever step it has already reached.
  const [party, setParty] = useState(celebrate);
  useEffect(() => {
    if (!party) return;
    const t = setTimeout(() => setParty(false), 1600);
    return () => clearTimeout(t);
  }, [party]);
  const eta = new Date(order.estimated_delivery_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <section className={`order-card ${stage.live ? "is-live" : ""}`} aria-label="Your order">
      {party && (
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 22 }, (_, i) => {
            const angle = (i / 22) * Math.PI * 2;
            const reach = 90 + ((i * 37) % 70);
            return <span key={i} style={{ "--x": `${Math.cos(angle) * reach}px`, "--y": `${Math.sin(angle) * reach - 40}px`, "--r": `${(i * 97) % 360}deg`, "--c": CONFETTI[i % CONFETTI.length], "--d": `${(i % 5) * 30}ms` } as React.CSSProperties} />;
          })}
        </div>
      )}
      <p className="order-head"><strong>{stage.label}</strong><span>{order.restaurant_name} · ₹{order.total}</span></p>
      {stage.step >= 0 && (
        <ol className="order-steps">
          {STAGE_STEPS.map((s, i) => (
            <li key={s} className={i < stage.step ? "done" : i === stage.step ? "now" : ""} aria-current={i === stage.step ? "step" : undefined}>{s}</li>
          ))}
        </ol>
      )}
      {stage.live && <p className="order-eta">Arrives around <strong>{eta}</strong></p>}
      {stage.live && order.can_cancel && onCancel && <button type="button" className="order-cancel" onClick={onCancel}>Cancel order</button>}
    </section>
  );
}

export function ConfirmCard({ preview, active, onConfirm, onChange }: { preview: Preview; active: boolean; onConfirm: () => void; onChange: () => void }) {
  const { cart } = preview;
  return (
    <section className={`confirm ${active ? "" : "confirm-old"}`} aria-label="Order preview">
      <p className="confirm-head"><span>{cart.restaurant_name}</span>{active && <span className="confirm-wait">Waiting for your yes</span>}</p>
      <ul>
        {cart.items.map((i) => (
          <li key={i.name}><span>{i.quantity} × {i.name}</span><span>₹{i.line_total}</span></li>
        ))}
      </ul>
      <p className="confirm-total"><span>To pay{cart.eta_minutes ? `, about ${cart.eta_minutes} min` : ""}</span><strong>₹{cart.total}</strong></p>
      {preview.high_value && <p className="confirm-warn">This is above ₹2,000, so Genie asks you to confirm the amount.</p>}
      {preview.over_budget && !preview.high_value && <p className="confirm-warn">This is over your usual budget.</p>}
      {active && (
        <div className="confirm-actions">
          <button type="button" className="confirm-go" onClick={onConfirm}>Place order ₹{cart.total}</button>
          <button type="button" className="confirm-change" onClick={onChange}>Change something</button>
        </div>
      )}
    </section>
  );
}

const BLOCK_TITLE: Record<string, string> = {
  ALLERGEN: "Blocked: allergy",
  DIET_VIOLATION: "Blocked: diet",
  RESTAURANT_CLOSED: "Restaurant closed",
  NEEDS_USER_YES: "Waiting for your yes",
  HIGH_VALUE_NOT_CONFIRMED: "Needs your confirmation",
  OVER_BUDGET_NOT_CONFIRMED: "Over your budget",
};

export function Blocks({ blocks }: { blocks: Block[] }) {
  const seen = new Set<string>();
  const unique = blocks.filter((b) => !seen.has(b.message) && seen.add(b.message));
  if (!unique.length) return null;
  return (
    <>
      {unique.map((b) => (
        <p key={b.message} className={`block block-${b.code === "ALLERGEN" || b.code === "DIET_VIOLATION" ? "safety" : "info"}`} role="status">
          <strong>{BLOCK_TITLE[b.code] ?? "Stopped"}</strong> {b.message}
        </p>
      ))}
    </>
  );
}
