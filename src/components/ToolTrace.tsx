"use client";
import { getToolOrDynamicToolName, type UIMessage } from "ai";
import { photoFor } from "./photos";
import { payload } from "./turn";

type ToolPart = { type: string; state: string; input?: any; output?: any; errorText?: string };

export const LABELS: Record<string, string> = {
  search_restaurants: "Searched restaurants",
  get_menu: "Opened menu",
  add_to_cart: "Added to cart",
  update_cart_item: "Changed quantity",
  clear_cart: "Cleared cart",
  view_cart: "Checked cart",
  preview_order: "Prepared preview",
  place_order: "Placed order",
  track_order: "Checked order status",
  cancel_order: "Cancelled order",
};

function describeInput(input: Record<string, unknown> | undefined): string {
  if (!input) return "";
  return Object.entries(input)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k.replace(/_/g, " ")} ${typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(", ");
}

export function describeOutput(name: string, out: any): string {
  const data = payload(out);
  if (!data) return "";
  if (data.error) return `${data.error.code}: ${data.error.message}`;
  if (name === "search_restaurants") { const n = data.results?.length ?? 0; return n === 1 ? "1 restaurant matches" : `${n} restaurants match`; }
  if (name === "get_menu") return `${data.dishes?.length ?? 0} dishes you can eat${data.hidden_count ? `, ${data.hidden_count} hidden for your diet or allergies` : ""}`;
  if (typeof data === "object" && "total" in data && "items" in data) {
    const n = data.items.reduce((sum: number, i: { quantity: number }) => sum + i.quantity, 0);
    return `${n} item${n === 1 ? "" : "s"}, ₹${data.total}`;
  }
  if (data.confirmation_id) return `₹${data.cart.total}, waiting for your yes`;
  if (data.order_id) return `${data.order_id}, ${data.status.replace(/_/g, " ").toLowerCase()}`;
  return "";
}

/** One thin rail row per tool call: what Genie did, with what, and what came back. */
export function ToolTrace({ part }: { part: UIMessage["parts"][number] }) {
  const p = part as unknown as ToolPart;
  const name = getToolOrDynamicToolName(part as never);
  const data = payload(p.output);
  const failed = p.state === "output-error" || p.output?.isError || data?.error;
  const done = p.state === "output-available" || p.state === "output-error";
  return (
    <details className={`rail ${failed ? "rail-refused" : ""}`}>
      <summary>
        <span className="rail-name">{LABELS[name] ?? name}</span>
        <span className="rail-detail">{done ? describeOutput(name, p.output) || p.errorText : "working…"}</span>
      </summary>
      <code>
        {name}({describeInput(p.input)})
      </code>
    </details>
  );
}

const ICON: Record<string, string> = {
  search_restaurants: "M10.5 4a6.5 6.5 0 1 0 4 11.6l4.4 4.4 1.4-1.4-4.4-4.4A6.5 6.5 0 0 0 10.5 4zm0 2a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z",
  get_menu: "M6 3h12v18H6zM9 7h6M9 11h6M9 15h4",
  add_to_cart: "M4 5h2l2 10h10l2-7H7M10 20a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01",
  update_cart_item: "M4 5h2l2 10h10l2-7H7",
  clear_cart: "M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13",
  view_cart: "M4 5h2l2 10h10l2-7H7",
  preview_order: "M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21zM10 8h4M10 12h4",
  place_order: "M5 12l4.5 4.5L19 7",
  track_order: "M3 13h11V7h4l3 4v2M6 17a2 2 0 1 0 0-.01M17 17a2 2 0 1 0 0-.01",
  cancel_order: "M6 6l12 12M18 6 6 18",
};

/** A stack of photos of what the search found. */
function Found({ data }: { data: any }) {
  const dishes: { name: string; diet_type: "veg" | "egg" | "nonveg" }[] = (data?.results ?? []).flatMap((r: any) => r.matching_dishes ?? []);
  const srcs = [...new Set(dishes.map((d) => photoFor(d)).filter(Boolean))].slice(0, 4) as string[];
  if (!srcs.length) return null;
  return (
    <span className="found" aria-hidden="true">
      {srcs.map((s, i) => <img key={s} src={s} alt="" style={{ "--i": i } as React.CSSProperties} />)}
    </span>
  );
}

/** Genie's steps for one turn, lighting up as they finish; folds into "How Genie got here" afterwards. */
export function Steps({ parts, live }: { parts: UIMessage["parts"]; live: boolean }) {
  if (!parts.length) return null;
  const rows = parts.map((part) => {
    const p = part as unknown as ToolPart;
    const name = getToolOrDynamicToolName(part as never);
    const data = payload(p.output);
    const failed = p.state === "output-error" || p.output?.isError || data?.error;
    const done = p.state === "output-available" || p.state === "output-error";
    return { name, p, failed, done, detail: done ? describeOutput(name, p.output) || p.errorText || "" : "working…" };
  });
  const refused = rows.filter((r) => r.failed).length;
  return (
    <details className={`steps ${live ? "is-live" : ""}`} open={live || undefined}>
      <summary>
        {live ? "Working on it" : "How Genie got here"} <span>{rows.length} step{rows.length > 1 ? "s" : ""}{refused ? `, ${refused} stopped by a rule` : ""}</span>
      </summary>
      <ol>
        {rows.map((r, i) => (
          <li key={i} className={`step ${r.failed ? "is-refused" : r.done ? "is-done" : "is-running"}`}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d={ICON[r.name] ?? ICON.place_order} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="step-name">{LABELS[r.name] ?? r.name}</span>
            <span className="step-detail">{r.detail}</span>
            {r.name === "search_restaurants" && r.done && !r.failed && <Found data={payload(r.p.output)} />}
            <code>{r.name}({describeInput(r.p.input)})</code>
          </li>
        ))}
      </ol>
    </details>
  );
}
