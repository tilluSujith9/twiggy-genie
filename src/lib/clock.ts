/** Current time for request handlers; tests pin it with setNow. */
let fixed: Date | null = null;
export const now = (): Date => fixed ?? new Date();
export function setNow(d: Date | null): void {
  fixed = d;
}
