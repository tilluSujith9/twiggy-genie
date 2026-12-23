/**
 * The bill on screen moves the moment you tap; the server catches up behind it.
 *
 * `project` draws the bill as it will be once the pending taps land. `BillSync` sends those taps:
 * one request in flight per dish, rapid taps folded into the latest quantity, the server's answer
 * taken as the truth, and a refused change rolled back with the server's reason. The server still
 * applies every rule (diet, allergens, one restaurant per bill, the quantity cap).
 */

export type BillLine = { dish_id: string; name: string; price?: number; quantity: number; line_total: number };
export type BillCart = {
  restaurant_name: string | null;
  items: BillLine[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_minutes: number | null;
  budget: number | null;
  over_budget: boolean;
};
export type KnownDish = { dish_id: string; name: string; price: number; restaurant_name: string };

const DELIVERY_FEE = 30;

export function project(cart: BillCart, targets: Map<string, number>, known: Map<string, KnownDish>): BillCart {
  if (!targets.size) return cart;
  const items: BillLine[] = [];
  for (const line of cart.items) {
    const want = targets.get(line.dish_id);
    if (want === undefined) items.push(line);
    else if (want > 0) {
      const price = line.price ?? Math.round(line.line_total / line.quantity);
      items.push({ ...line, price, quantity: want, line_total: price * want });
    }
  }
  let restaurant = cart.restaurant_name;
  for (const [dishId, want] of targets) {
    if (want <= 0 || cart.items.some((i) => i.dish_id === dishId)) continue;
    const d = known.get(dishId);
    if (!d) continue;
    items.push({ dish_id: d.dish_id, name: d.name, price: d.price, quantity: want, line_total: d.price * want });
    restaurant ??= d.restaurant_name;
  }
  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  const fee = items.length ? cart.delivery_fee || DELIVERY_FEE : 0;
  const total = items.length ? subtotal + fee : 0;
  return {
    ...cart,
    restaurant_name: items.length ? restaurant : null,
    items,
    subtotal,
    total,
    over_budget: cart.budget !== null && total > cart.budget,
  };
}

type Op = { method: "POST" | "PATCH"; dish_id: string; quantity: number };

export class BillSync {
  private server: BillCart | null = null;
  private targets = new Map<string, number>();
  private flying = new Set<string>();
  private waiters: (() => void)[] = [];

  constructor(
    private opts: {
      send: (op: Op) => Promise<BillCart>;
      onChange: (cart: BillCart) => void;
      onError: (dishId: string, message: string) => void;
      known: Map<string, KnownDish>;
    },
  ) {}

  /** A fresh bill from the server (a refresh, Genie's tools, a friend's add). Pending taps stay on top. */
  setServer(cart: BillCart): void {
    this.server = cart;
    this.emit();
  }

  /** The quantity the user wants for a dish; 0 removes it. Shows at once, sends in the background. */
  set(dishId: string, quantity: number): void {
    this.targets.set(dishId, Math.max(0, quantity));
    this.emit();
    void this.flush(dishId);
  }

  pending(): boolean {
    return this.targets.size > 0 || this.flying.size > 0;
  }

  /** Resolves when every tap has reached the server: checkout waits for this. */
  idle(): Promise<void> {
    if (!this.pending()) return Promise.resolve();
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  /** Forget pending taps (e.g. the bill was cleared). */
  reset(cart: BillCart): void {
    this.targets.clear();
    this.setServer(cart);
  }

  view(): BillCart | null {
    return this.server && project(this.server, this.targets, this.opts.known);
  }

  private emit(): void {
    const v = this.view();
    if (v) this.opts.onChange(v);
  }

  private async flush(dishId: string): Promise<void> {
    if (this.flying.has(dishId)) return;
    this.flying.add(dishId);
    try {
      for (;;) {
        const want = this.targets.get(dishId);
        if (want === undefined) break;
        const onBill = this.server?.items.some((i) => i.dish_id === dishId) ?? false;
        if (!onBill && want === 0) {
          this.targets.delete(dishId);
          break;
        }
        const op: Op = onBill ? { method: "PATCH", dish_id: dishId, quantity: want } : { method: "POST", dish_id: dishId, quantity: want };
        try {
          const cart = await this.opts.send(op);
          this.server = cart;
          if (this.targets.get(dishId) === want) this.targets.delete(dishId); // no newer tap: done
        } catch (e) {
          this.targets.delete(dishId);
          this.opts.onError(dishId, e instanceof Error ? e.message : String(e));
          break;
        } finally {
          this.emit();
        }
      }
    } finally {
      this.flying.delete(dishId);
      if (!this.pending()) for (const w of this.waiters.splice(0)) w();
    }
  }
}
