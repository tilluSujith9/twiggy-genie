import { describe, expect, it } from "vitest";
import { BillSync, project, type BillCart } from "@/components/bill";

const empty: BillCart = { restaurant_name: null, items: [], subtotal: 0, delivery_fee: 30, total: 0, eta_minutes: null, budget: 500, over_budget: false };
const dosa = { dish_id: "D1", name: "Masala Dosa", price: 120, restaurant_name: "Chaat Hub 1" };
const idli = { dish_id: "D2", name: "Idli", price: 80, restaurant_name: "Chaat Hub 1" };
const known = new Map([[dosa.dish_id, dosa], [idli.dish_id, idli]]);
const cartOf = (lines: [typeof dosa, number][]): BillCart => {
  const items = lines.map(([d, q]) => ({ dish_id: d.dish_id, name: d.name, price: d.price, quantity: q, line_total: d.price * q }));
  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  return { ...empty, restaurant_name: items.length ? "Chaat Hub 1" : null, items, subtotal, total: items.length ? subtotal + 30 : 0, over_budget: subtotal + 30 > 500 };
};

describe("project: the bill as it will be once pending taps land", () => {
  it("adds a dish the bill doesn't have yet, with its price and the delivery fee", () => {
    const c = project(empty, new Map([["D1", 2]]), known);
    expect(c.items).toEqual([{ dish_id: "D1", name: "Masala Dosa", price: 120, quantity: 2, line_total: 240 }]);
    expect(c).toMatchObject({ restaurant_name: "Chaat Hub 1", subtotal: 240, total: 270, over_budget: false });
  });
  it("changes and removes lines, and an emptied bill has no fee or restaurant", () => {
    const base = cartOf([[dosa, 1], [idli, 1]]);
    expect(project(base, new Map([["D1", 3]]), known)).toMatchObject({ subtotal: 440, total: 470 });
    expect(project(base, new Map([["D1", 0], ["D2", 0]]), known)).toMatchObject({ items: [], subtotal: 0, total: 0, restaurant_name: null });
  });
  it("flags going over budget straight away", () => {
    expect(project(empty, new Map([["D1", 4]]), known).over_budget).toBe(true);
  });
  it("with nothing pending it is the server's bill", () => {
    const base = cartOf([[dosa, 1]]);
    expect(project(base, new Map(), known)).toEqual(base);
  });
});

/** A fake server: records requests, answers when told to. */
function fakeServer(start: BillCart) {
  let cart = start;
  const calls: string[] = [];
  const waiting: (() => void)[] = [];
  const send = (op: { method: "POST" | "PATCH"; dish_id: string; quantity: number }) =>
    new Promise<BillCart>((resolve, reject) => {
      calls.push(`${op.method} ${op.dish_id} ${op.quantity}`);
      waiting.push(() => {
        if (op.dish_id === "BAD") return reject(new Error("Contains peanut"));
        const others = cart.items.filter((i) => i.dish_id !== op.dish_id).map((i) => [known.get(i.dish_id)!, i.quantity] as [typeof dosa, number]);
        cart = cartOf(op.quantity > 0 ? [...others, [known.get(op.dish_id)!, op.quantity]] : others);
        resolve(cart);
      });
    });
  return { send, calls, answer: async () => { waiting.shift()!(); await new Promise((r) => setTimeout(r, 0)); } };
}

describe("BillSync: taps show at once and reach the server in order", () => {
  it("rapid taps on one dish become one request for the final quantity after the first", async () => {
    const server = fakeServer(empty);
    let shown = empty;
    const sync = new BillSync({ send: server.send, onChange: (c) => (shown = c), onError: () => {}, known });
    sync.setServer(empty);
    sync.set("D1", 1);
    expect(shown.items[0].quantity).toBe(1); // on screen before any answer
    sync.set("D1", 2);
    sync.set("D1", 3);
    expect(shown.items[0].quantity).toBe(3);
    expect(server.calls).toEqual(["POST D1 1"]); // one request in flight per dish
    await server.answer();
    expect(server.calls).toEqual(["POST D1 1", "PATCH D1 3"]);
    expect(shown.items[0].quantity).toBe(3); // no flicker back to 1
    await server.answer();
    expect(sync.pending()).toBe(false);
    expect(shown.items[0].quantity).toBe(3);
  });

  it("a refused change goes back to the server's bill and reports why", async () => {
    const server = fakeServer(empty);
    known.set("BAD", { dish_id: "BAD", name: "Peanut Chikki", price: 50, restaurant_name: "Chaat Hub 1" });
    let shown = empty;
    const errors: string[] = [];
    const sync = new BillSync({ send: server.send, onChange: (c) => (shown = c), onError: (_d, m) => errors.push(m), known });
    sync.setServer(empty);
    sync.set("BAD", 1);
    expect(shown.items).toHaveLength(1);
    await server.answer();
    expect(shown.items).toHaveLength(0);
    expect(errors).toEqual(["Contains peanut"]);
  });

  it("idle() resolves once every pending change has landed", async () => {
    const server = fakeServer(empty);
    const sync = new BillSync({ send: server.send, onChange: () => {}, onError: () => {}, known });
    sync.setServer(empty);
    sync.set("D1", 1);
    let done = false;
    void sync.idle().then(() => (done = true));
    await new Promise((r) => setTimeout(r, 0));
    expect(done).toBe(false);
    await server.answer();
    await new Promise((r) => setTimeout(r, 0));
    expect(done).toBe(true);
  });

  it("a server refresh while a change is pending keeps showing the pending quantity", async () => {
    const server = fakeServer(empty);
    let shown = empty;
    const sync = new BillSync({ send: server.send, onChange: (c) => (shown = c), onError: () => {}, known });
    sync.setServer(empty);
    sync.set("D1", 2);
    sync.setServer(cartOf([[idli, 1]])); // e.g. a friend added idli meanwhile
    expect(shown.items.map((i) => `${i.dish_id}x${i.quantity}`).sort()).toEqual(["D1x2", "D2x1"]);
  });
});
