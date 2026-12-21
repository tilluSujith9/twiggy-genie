/** Current time for request handlers. Tests pin it with setNow. For demos outside restaurant
 * hours, DEMO_IST_TIME=HH:MM starts the clock at that IST time today and lets it run on. */
let fixed: Date | null = null;
let demoOffsetMs: number | null = null;

function demoOffset(): number {
  if (demoOffsetMs !== null) return demoOffsetMs;
  const [h, m] = process.env.DEMO_IST_TIME!.split(":").map(Number);
  const real = new Date();
  const istToday = new Date(real.getTime() + 330 * 60000);
  const target = Date.UTC(istToday.getUTCFullYear(), istToday.getUTCMonth(), istToday.getUTCDate(), h, m) - 330 * 60000;
  demoOffsetMs = target - real.getTime();
  return demoOffsetMs;
}

export const now = (): Date => {
  if (fixed) return fixed;
  if (!process.env.DEMO_IST_TIME) return new Date();
  const offset = demoOffset(); // before reading Date.now(), or the first call lands a millisecond early
  return new Date(Date.now() + offset);
};

export function setNow(d: Date | null): void {
  fixed = d;
  demoOffsetMs = null;
}
