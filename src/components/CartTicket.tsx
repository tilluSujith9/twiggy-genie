"use client";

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
                  <tr key={i.dish_id}>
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
