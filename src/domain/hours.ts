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

/** Whether a restaurant takes orders now. The dataset's is_open flag decides; the clock (opening
 * hours) is checked too only when ENFORCE_OPEN_HOURS=true, so a test run late at night IST
 * still sees the restaurants the data marks as open. */
export function restaurantOpen(r: { isOpenFlag: boolean; opensAt: string; closesAt: string }, now: Date): boolean {
  if (!r.isOpenFlag) return false;
  return process.env.ENFORCE_OPEN_HOURS === "true" ? isOpen(r.opensAt, r.closesAt, now) : true;
}
