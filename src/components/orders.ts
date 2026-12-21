/** The newest order that is still on its way (orders come newest first), so a reload keeps tracking it. */
export function activeOrder<T extends { status: string }>(orders: T[]): T | null {
  return orders.find((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED") ?? null;
}
