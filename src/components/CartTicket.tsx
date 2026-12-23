"use client";
import { artFor } from "./dishArt";
import { DishArt } from "./GenieArt";
import { ownPhoto } from "./photos";
import { GroupInvite } from "./GroupInvite";
import { GroupSplit, type Share } from "./GroupSplit";
import type { BillAction } from "./turn";

export type HostGroup = { code: string; lines: { dish_id: string; by: { name: string; quantity: number }[] }[]; people: Share[] } | null;

export type CartView = {
  restaurant_name: string | null;
  items: { dish_id: string; name: string; price?: number; quantity: number; line_total: number }[];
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
      <DishArt id="thali" size={30} />
      <span className="route-line" />
      <svg className={`route-rider ${status === "OUT_FOR_DELIVERY" ? "is-moving" : ""}`} viewBox="0 0 40 28" width="34" height="24">
        <circle cx="8" cy="21" r="5" fill="none" stroke="#1B1F3B" strokeWidth="2.6" />
        <circle cx="32" cy="21" r="5" fill="none" stroke="#1B1F3B" strokeWidth="2.6" />
        <path d="M8 21h12l6-9h6l3 9" fill="none" stroke="#1B1F3B" strokeWidth="2.6" strokeLinejoin="round" />
        <rect x="4" y="6" width="12" height="9" rx="2" fill="#FFD25E" />
        <circle cx="25" cy="5" r="3.4" fill="#E2553D" />
      </svg>
      <svg viewBox="0 0 24 24" width="24" height="24">
        <path d="M3 11 12 3l9 8v10H3z" fill="#8A3A1E" />
        <rect x="9.5" y="14" width="5" height="7" fill="#FFD25E" />
      </svg>
    </div>
  );
}

/** The order as a paper bill, from the user's design. The live order replaces it once placed. */
/**
 * "Review my order" asks the server for the final total (a preview with its confirmation id);
 * "Place order" is the user's yes for exactly that total. Both are direct, so they take a moment, not a Genie turn.
 */
export function CartTicket({ cart, order, action, paying, onAct, onEdit, onGroupStart, group, open = false, onClose }: { open?: boolean; onClose?: () => void; group: HostGroup; cart: CartView | null; order: OrderView | null; action: BillAction; paying: "" | "review" | "place"; onAct: () => void; onEdit: (dishId: string | null, quantity: number) => void; onGroupStart: () => void }) {
  const items = cart?.items ?? [];
  const live = order && order.status !== "DELIVERED" && order.status !== "CANCELLED";
  return (
    <section id="bill" className={`bill${open ? " is-open" : ""}`} aria-label="Your bill">
      {onClose && <button type="button" className="bill-close" onClick={onClose}>Close</button>}
      <div className="bill-top" />
      <div className="bill-paper">
        <div className="bill-head">
          <h2>Your bill</h2>
          <span>{items.length ? cart!.restaurant_name : order && !items.length ? order.order_id : ""}</span>
        </div>
        <div className="bill-rule" />

        {items.length > 0 && (
          <>
            <div className="bill-lines">
              {items.map((i) => {
                const art = artFor({ name: i.name });
                return (
                  <div key={i.dish_id} className="bill-line" data-line={i.dish_id}>
                    {ownPhoto(i.name) ? <img className="bill-pic" src={ownPhoto(i.name)!} alt="" width={50} height={50} /> : <DishArt id={art.id} tile={art.tile} size={50} />}
                    <div className="bill-name">
                      {i.name}
                      {(group?.lines.find((l) => l.dish_id === i.dish_id)?.by.length ?? 0) > 0 && (
                        <span className="bill-who">for {group!.lines.find((l) => l.dish_id === i.dish_id)!.by.map((b) => `${b.name}${b.quantity > 1 ? ` ×${b.quantity}` : ""}`).join(", ")}</span>
                      )}
                    </div>
                    <div className="bill-amt">₹{i.line_total}</div>
                    <div className="bill-sub">
                      <span>₹{i.price ?? Math.round(i.line_total / i.quantity)} each</span>
                      <span className="bill-qty">
                        <button type="button" onClick={() => onEdit(i.dish_id, i.quantity - 1)} aria-label={i.quantity > 1 ? `One less ${i.name}` : `Remove ${i.name}`}>−</button>
                        <span key={i.quantity} className="bump">{i.quantity}</span>
                        <button type="button" onClick={() => onEdit(i.dish_id, i.quantity + 1)} aria-label={`One more ${i.name}`} disabled={i.quantity >= MAX_PER_DISH} title={i.quantity >= MAX_PER_DISH ? `Up to ${MAX_PER_DISH} per dish` : undefined}>+</button>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="bill-rule" />
            <div className="bill-sums">
              <div><span>Food</span><span>₹{cart!.subtotal}</span></div>
              <div><span>Delivery</span><span>₹{cart!.delivery_fee}</span></div>
            </div>
            <div className="bill-total"><span>To pay</span><strong key={cart!.total} className="bump">₹{cart!.total}</strong></div>
            {group && <GroupSplit people={group.people} />}
            {cart!.over_budget && <p className="bill-warn">This is over your usual ₹{cart!.budget}.</p>}
            {action && (
              <button type="button" className={`bill-go ${action.kind === "place" ? "is-place" : ""} ${paying ? "is-busy" : ""}`} onClick={onAct} disabled={!!paying} aria-busy={!!paying}>
                {paying === "review" ? "Checking your bill…" : paying === "place" ? "Placing your order…" : action.kind === "place" ? (action.confirmAmount ? `Confirm ₹${action.total} and place order` : `Place order ₹${action.total}`) : "Review my order"}
              </button>
            )}
            <p className="bill-note">{action?.kind === "place" ? (action.preview.high_value ? `This is above ₹2,000, so please confirm the amount. Pay when it arrives.` : action.preview.over_budget ? `This is over your usual ₹${cart!.budget}. Pay when it arrives.` : "Pay when it arrives") : `Arrives in about ${cart!.eta_minutes} min. You'll see the final total before anything is ordered.`}</p>
            <GroupInvite onStart={onGroupStart} />
            <button type="button" className="bill-clear" onClick={() => onEdit(null, 0)}>Clear the bill</button>
          </>
        )}

        {!items.length && !order && <p className="bill-empty">Nothing here yet. Ask Genie for a dish, or tap Add on one in the chat.</p>}

        {order && !items.length && (
          <div className="bill-order" aria-live="polite">
            {order.status !== "CANCELLED" && <div className="stamp" role="status">{order.status === "DELIVERED" ? "Delivered" : "Order placed"}</div>}
            <p className="bill-from">{order.restaurant_name}, ₹{order.total}</p>
            {order.status !== "CANCELLED" && <Route status={order.status} />}
            <ol className="track">
              {(order.status === "CANCELLED" ? order.timeline.map((t) => t.status) : STEPS).map((s) => {
                const hit = order.timeline.find((t) => t.status === s);
                return (
                  <li key={s} className={hit ? (s === order.status ? "now" : "done") : ""}>
                    {label(s)} {hit && <span>{time(hit.at)}</span>}
                  </li>
                );
              })}
            </ol>
            {live && <p className="bill-note">Expected by {time(order.estimated_delivery_at)}</p>}
          </div>
        )}
      </div>
      <div className="bill-edge" aria-hidden="true" />
    </section>
  );
}
