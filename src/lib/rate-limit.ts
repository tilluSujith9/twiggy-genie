// Fixed-window rate limit, in memory. Per server instance, which is enough to stop one client
// hammering an expensive endpoint; it is not a quota system.
const windows = new Map<string, { start: number; count: number }>();

export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const w = windows.get(key);
  if (!w || now - w.start >= windowMs) {
    windows.set(key, { start: now, count: 1 });
    if (windows.size > 10_000) windows.clear();
    return true;
  }
  if (w.count >= limit) return false;
  w.count++;
  return true;
}
