const IST_OFFSET_MIN = 330;

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

/** Whether a restaurant with IST opening hours is open at `now`. Hours may span midnight. */
export function isOpen(opensAt: string, closesAt: string, now: Date): boolean {
  const t = (now.getUTCHours() * 60 + now.getUTCMinutes() + IST_OFFSET_MIN) % 1440;
  const open = minutes(opensAt);
  const close = minutes(closesAt);
  if (open === close) return true;
  return open < close ? t >= open && t < close : t >= open || t < close;
}
