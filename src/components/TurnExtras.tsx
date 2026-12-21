"use client";
import { cuisineOfDish, FoodArt } from "./FoodArt";
import { photoFor } from "./photos";
import { SlideToConfirm } from "./SlideToConfirm";
import type { Block, DishCard, Preview } from "./turn";

/** The plate flies from the card into the receipt (or the cart bar on a phone). */
function flyToCart(from: Element | null) {
  if (!from || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = [...document.querySelectorAll(".ticket, .ticket-bar")].find((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== "none");
  if (!target) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const clone = from.cloneNode(true) as HTMLElement;
  Object.assign(clone.style, { position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, zIndex: "50", pointerEvents: "none", margin: "0" });
  document.body.append(clone);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + Math.min(60, b.height / 2) - (a.top + a.height / 2);
  clone
    .animate(
      [
        { transform: "translate(0, 0) scale(1) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) scale(0.8) rotate(160deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.25) rotate(300deg)`, opacity: 0.3 },
      ],
      { duration: 750, easing: "cubic-bezier(0.45, 0, 0.55, 1)" },
    )
    .finished.then(() => clone.remove(), () => clone.remove());
}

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

export function DishCards({ dishes, onAdd, active }: { dishes: DishCard[]; onAdd: (d: DishCard) => void; active: boolean }) {
  if (!dishes.length) return null;
  return (
    <ul className="dishes" aria-label="Suggested dishes">
      {dishes.map((d, i) => (
        <li key={d.dish_id} className="dish" style={{ "--i": i } as React.CSSProperties}>
          {(() => {
            const src = photoFor({ name: d.name, diet_type: d.diet_type, cuisine: cuisineOfDish(d.name) });
            return src ? <img src={src} alt="" className="dish-art dish-photo" loading="lazy" /> : <FoodArt cuisine={cuisineOfDish(d.name)} size={84} className="dish-art" />;
          })()}
          <div className="dish-top">
            <DietMark diet={d.diet_type} />
            {d.jain && <span className="dish-tag">Jain</span>}
          </div>
          <p className="dish-name">{d.name}</p>
          <p className="dish-from">{d.restaurant_name}</p>
          <p className="dish-facts">
            <span className={`spice spice-${d.spice}`}>{SPICE[d.spice]}</span>
            <span>{d.eta_minutes} min</span>
          </p>
          <div className="dish-bottom">
            <strong>₹{d.price}</strong>
            {active && (
              <button type="button" onClick={(e) => { flyToCart(e.currentTarget.closest(".dish")?.querySelector(".dish-art") ?? null); onAdd(d); }} aria-label={`Add ${d.name}`}>
                Add
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ConfirmCard({ preview, active, onConfirm, onChange }: { preview: Preview; active: boolean; onConfirm: () => void; onChange: () => void }) {
  const { cart } = preview;
  return (
    <section className={`confirm ${active ? "" : "confirm-old"}`} aria-label="Order preview">
      <p className="confirm-head"><span>Your order</span><span>Waiting for your yes</span></p>
      <p className="confirm-title">{cart.restaurant_name}</p>
      <ul>
        {cart.items.map((i) => (
          <li key={i.name}>
            <span>
              {i.quantity} x {i.name}
            </span>
            <span>₹{i.line_total}</span>
          </li>
        ))}
      </ul>
      <p className="confirm-total">
        Total ₹{cart.total}
        {cart.eta_minutes ? <span>, about {cart.eta_minutes} min</span> : null}
      </p>
      {preview.high_value && <p className="confirm-warn">This is above ₹2,000, so Genie will ask you to confirm the amount.</p>}
      {preview.over_budget && !preview.high_value && <p className="confirm-warn">This is over your usual budget.</p>}
      {active ? (
        <div className="confirm-actions">
          <SlideToConfirm label={`Place order ₹${cart.total}`} onConfirm={onConfirm} />
          <button type="button" className="ghost" onClick={onChange}>
            Change something
          </button>
        </div>
      ) : null}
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
