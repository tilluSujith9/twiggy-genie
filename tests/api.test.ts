import { beforeAll, describe, expect, it } from "vitest";
import { setDb } from "@/db/client";
import { DELETE as clearCartRoute, GET as getCart, PATCH as patchCart, POST as addCart } from "@/app/api/cart/route";
import { GET as menu } from "@/app/api/restaurants/[id]/menu/route";
import { GET as search } from "@/app/api/restaurants/route";
import { POST as preview } from "@/app/api/orders/preview/route";
import { GET as listOrdersRoute, POST as place } from "@/app/api/orders/route";
import { GET as track } from "@/app/api/orders/[id]/route";
import { POST as cancel } from "@/app/api/orders/[id]/cancel/route";
import { setNow } from "@/lib/clock";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

let token = "";
const req = (url: string, init: RequestInit = {}, auth = true) =>
  new Request(`http://x${url}`, { ...init, headers: { "content-type": "application/json", ...(auth ? { authorization: `Bearer ${token}` } : {}) } });
const params = (p: Record<string, string>) => ({ params: Promise.resolve(p) });

beforeAll(async () => {
  const db = await seededDb();
  setDb(db);
  setNow(ist("12:00"));
  token = (await makeUser(db, { diet: "veg", city: "Bengaluru" })).token;
});

describe("REST API", () => {
  it("401 without a token", async () => {
    expect((await search(req("/api/restaurants", {}, false))).status).toBe(401);
  });

  it("searches with query-string filters", async () => {
    const res = await search(req("/api/restaurants?query=dosa&max_price=150"));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.results[0].restaurant_id).toBe("r02");
  });

  it("returns a menu and 404 for an unknown restaurant", async () => {
    expect((await menu(req("/api/restaurants/r02/menu"), params({ id: "r02" }))).status).toBe(200);
    expect((await menu(req("/api/restaurants/zz/menu"), params({ id: "zz" }))).status).toBe(404);
  });

  it("maps guardrail errors to 400 with a code", async () => {
    const res = await addCart(req("/api/cart", { method: "POST", body: JSON.stringify({ dish_id: "r01-d01", quantity: 1 }) }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("DIET_VIOLATION");
  });

  it("runs add → update → preview → place → track → cancel", async () => {
    await clearCartRoute(req("/api/cart", { method: "DELETE" }));
    expect((await addCart(req("/api/cart", { method: "POST", body: JSON.stringify({ dish_id: "r02-d01" }) }))).status).toBe(200);
    const patched = await (await patchCart(req("/api/cart", { method: "PATCH", body: JSON.stringify({ dish_id: "r02-d01", quantity: 2 }) }))).json();
    expect(patched.cart.items[0].quantity).toBe(2);
    expect((await (await getCart(req("/api/cart"))).json()).cart.total).toBe(250);
    const p = await (await preview(req("/api/orders/preview", { method: "POST" }))).json();
    const placed = await place(req("/api/orders", { method: "POST", body: JSON.stringify({ confirmation_id: p.confirmation_id }) }));
    expect(placed.status).toBe(201);
    const order = (await placed.json()).order;
    expect(order.status).toBe("PLACED");
    const tracked = await (await track(req(`/api/orders/${order.order_id}`), params({ id: order.order_id }))).json();
    expect(tracked.order.order_id).toBe(order.order_id);
    expect((await (await listOrdersRoute(req("/api/orders"))).json()).orders).toHaveLength(1);
    const cancelled = await (await cancel(req(`/api/orders/${order.order_id}/cancel`, { method: "POST" }), params({ id: order.order_id }))).json();
    expect(cancelled.order.status).toBe("CANCELLED");
  });

  it("refuses to place without a confirmation id", async () => {
    const res = await place(req("/api/orders", { method: "POST", body: JSON.stringify({}) }));
    expect(res.status).toBe(400);
  });
});
