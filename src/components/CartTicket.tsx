"use client";
import { FoodArt } from "./FoodArt";

export type CartView = {
  restaurant_name: string | null;
  items: { dish_id: string; name: string; quantity: number; line_total: number }[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_minutes: number | null;
  budget: number | null;
  over_budget: boolean;
};
export type OrderView = { order_id: string; status: string; restaurant_name: string; total: number; estimated_delivery_at: string; timeline: { status: string; at: string }[] };

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/** Same cap as the server (MAX_QUANTITY in domain/cart.ts); the server is what enforces it. */
const MAX_PER_DISH = 20;

const PROGRESS: Record<string, number> = { PLACED: 0, ACCEPTED: 0.12, PREPARING: 0.3, OUT_FOR_DELIVERY: 0.68, DELIVERED: 1 };

/** Restaurant to door, with the rider moving as the status changes. */
function Route({ status }: { status: string }) {
  return (
    <div className="route" style={{ "--p": PROGRESS[status] ?? 0 } as React.CSSProperties} aria-hidden="true">
      <FoodArt cuisine="North Indian" size={26} className="route-end" />
      <span className="route-line" />
      <svg className={`route-rider ${status === "OUT_FOR_DELIVERY" ? "is-moving" : ""}`} viewBox="0 0 40 28" width="34" height="24">
        <circle cx="8" cy="21" r="5" fill="none" stroke="#16201a" strokeWidth="2.6" />
        <circle cx="32" cy="21" r="5" fill="none" stroke="#16201a" strokeWidth="2.6" />
        <path d="M8 21h12l6-9h6l3 9" fill="none" stroke="#16201a" strokeWidth="2.6" strokeLinejoin="round" />
        <rect x="4" y="6" width="12" height="9" rx="2" fill="#e3a21a" />
        <circle cx="25" cy="5" r="3.4" fill="#1e5b3a" />
      </svg>
      <svg className="route-end" viewBox="0 0 24 24" width="24" height="24">
        <path d="M3 11 12 3l9 8v10H3z" fill="#1e5b3a" />
        <rect x="9.5" y="14" width="5" height="7" fill="#e3a21a" />
      </svg>
    </div>
  );
}

/** The cart printed as a kitchen order ticket, with the live order underneath. */
export function CartTicket({ cart, order, open, onToggle, onEdit }: { cart: CartView | null; order: OrderView | null; open: boolean; onToggle: () => void; onEdit: (dishId: string | null, quantity: number) => void }) {
  const count = cart?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;
  return (
    <aside className={`ticket-wrap ${open ? "is-open" : ""}`} aria-label="Cart">
      <button className="ticket-bar" onClick={onToggle} aria-expanded={open}>
        <span>{count ? `${count} item${count > 1 ? "s" : ""}` : order ? `Order ${label(order.status).toLowerCase()}` : "Cart is empty"}</span>
        <strong>{count ? `₹${cart!.total}` : ""}</strong>
      </button>
      <div className="ticket">
        <p className="ticket-head">TWIGGY</p>
        {cart && cart.items.length ? (
          <>
            <p className="ticket-restaurant">{cart.restaurant_name}</p>
            <table>
              <tbody>
                {cart.items.map((i) => (
                  <tr key={i.dish_id} className="ticket-line">
                    <td className="qty">{i.quantity}x</td>
                    <td>
                      {i.name}
                      <span className="ticket-edit">
                        <button type="button" onClick={() => onEdit(i.dish_id, i.quantity - 1)} aria-label={`One less ${i.name}`}>−</button>
                        <button type="button" onClick={() => onEdit(i.dish_id, i.quantity + 1)} aria-label={`One more ${i.name}`} disabled={i.quantity >= MAX_PER_DISH} title={i.quantity >= MAX_PER_DISH ? `Up to ${MAX_PER_DISH} per dish` : undefined}>+</button>
                        <button type="button" onClick={() => onEdit(i.dish_id, 0)} aria-label={`Remove ${i.name}`}>Remove</button>
                      </span>
                    </td>
                    <td className="amt">{i.line_total}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td /><td>Delivery</td><td className="amt">{cart.delivery_fee}</td></tr>
                <tr className="ticket-total"><td /><td>Total ₹</td><td className="amt">{cart.total}</td></tr>
              </tfoot>
            </table>
            <p className="ticket-meta">Arrives in about {cart.eta_minutes} min</p>
            {cart.over_budget && <p className="ticket-warn">Over your usual ₹{cart.budget}</p>}
            <button type="button" className="ticket-clear" onClick={() => onEdit(null, 0)}>Clear cart</button>
          </>
        ) : order ? null : (
          <p className="ticket-empty">Nothing yet. Ask Genie for something and it lands here.</p>
        )}
        {order && (
          <div className="ticket-order" aria-live="polite">
            <p className="ticket-restaurant">Order {order.order_id}</p>
            {order.status !== "CANCELLED" && <Route status={order.status} />}
            <ol className="track">
              {(order.status === "CANCELLED" ? [...order.timeline.map((t) => t.status)] : STEPS).map((s) => {
                const hit = order.timeline.find((t) => t.status === s);
                return (
                  <li key={s} className={hit ? (s === order.status ? "now" : "done") : ""}>
                    {label(s)} {hit && <span>{time(hit.at)}</span>}
                  </li>
                );
              })}
            </ol>
            {order.status !== "DELIVERED" && order.status !== "CANCELLED" && <p className="ticket-meta">Expected by {time(order.estimated_delivery_at)}</p>}
          </div>
        )}
      </div>
    </aside>
  );
}
