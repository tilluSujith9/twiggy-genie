type Box = Pick<Element, "getBoundingClientRect" | "querySelector">;

const shown = (el: Box | null | undefined): el is Box => {
  if (!el) return false;
  const b = el.getBoundingClientRect();
  return b.width > 0 && b.height > 0;
};

/** Where the courier genie drops a dish: its row on the bill, else the bill, else (on phones,
 * where the bill is hidden) the slim bill bar. Null when none is on screen. */
export function landingSpot(bill: Box | null, bar: Box | null, dishId: string): Element | null {
  if (shown(bill)) {
    const row = bill.querySelector(`[data-line="${dishId}"]`);
    const icon = row?.querySelector("svg");
    return (shown(icon) ? icon : shown(row) ? row : bill) as Element;
  }
  return shown(bar) ? (bar as Element) : null;
}
