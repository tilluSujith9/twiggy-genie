import { addToCart, clearCart, updateCartItem, viewCart } from "@/domain/cart";
import { AddToCartInput, UpdateCartItemInput } from "@/domain/inputs";
import { json, route } from "@/lib/http";
import { now } from "@/lib/clock";

export const GET = route(async ({ db, user }) => json({ cart: await viewCart(db, user!, now()) }));

export const POST = route(async ({ db, req, user }) => {
  const { dish_id, quantity } = AddToCartInput.parse(await req.json());
  return json({ cart: await addToCart(db, user!, dish_id, quantity, now()) });
});

export const PATCH = route(async ({ db, req, user }) => {
  const { dish_id, quantity } = UpdateCartItemInput.parse(await req.json());
  return json({ cart: await updateCartItem(db, user!, dish_id, quantity, now()) });
});

export const DELETE = route(async ({ db, user }) => json({ cart: await clearCart(db, user!, now()) }));
