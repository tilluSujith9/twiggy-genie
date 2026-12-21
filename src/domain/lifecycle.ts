// Order status is derived from the time since placing, so no background worker is needed.
export const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof STATUSES)[number] | "CANCELLED";

type Timed = { placedAt: Date; cancelledAt: Date | null; maxPrepMinutes: number; etaMinutes: number };

export const simSpeed = () => Math.max(1, Number(process.env.SIM_SPEED ?? 1) || 1);

/** Minutes after placing (in simulated time) at which each status starts. */
function thresholds(o: Timed): number[] {
  const out = Math.max(o.maxPrepMinutes, 3);
  return [0, 1, 2, out, Math.max(o.etaMinutes, out + 1)];
}

export function statusAt(o: Timed, now: Date, speed = simSpeed()): OrderStatus {
  if (o.cancelledAt && o.cancelledAt <= now) return "CANCELLED";
  const elapsed = ((now.getTime() - o.placedAt.getTime()) / 60000) * speed;
  const t = thresholds(o);
  let i = 0;
  while (i + 1 < t.length && elapsed >= t[i + 1]) i++;
  return STATUSES[i];
}

export function timeline(o: Timed, now: Date, speed = simSpeed()): { status: OrderStatus; at: string }[] {
  const steps = thresholds(o)
    .map((min, i) => ({ status: STATUSES[i] as OrderStatus, at: new Date(o.placedAt.getTime() + (min / speed) * 60000) }))
    .filter((s) => s.at <= now && (!o.cancelledAt || s.at <= o.cancelledAt));
  if (o.cancelledAt && o.cancelledAt <= now) steps.push({ status: "CANCELLED", at: o.cancelledAt });
  return steps.map((s) => ({ status: s.status, at: s.at.toISOString() }));
}

export function deliveryTime(o: Timed, speed = simSpeed()): Date {
  return new Date(o.placedAt.getTime() + (thresholds(o)[4] / speed) * 60000);
}
