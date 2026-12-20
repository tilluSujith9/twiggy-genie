import { z } from "zod";
import { MAX_QUANTITY } from "./cart";

export const AddToCartInput = z.object({
  dish_id: z.string().describe("dish_id from search_restaurants or get_menu"),
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
});
export const UpdateCartItemInput = z.object({
  dish_id: z.string(),
  quantity: z.number().int().min(0).max(MAX_QUANTITY).describe("New quantity; 0 removes the dish"),
});
export const PlaceOrderInput = z.object({
  confirmation_id: z.string().describe("confirmation_id returned by preview_order"),
  confirm_high_value: z.boolean().optional().describe("Required true when the preview said high_value, after the user re-confirmed the amount"),
});
export const OrderIdInput = z.object({ order_id: z.string() });
