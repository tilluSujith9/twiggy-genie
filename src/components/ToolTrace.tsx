"use client";
import { getToolOrDynamicToolName, type UIMessage } from "ai";

type ToolPart = { type: string; state: string; input?: any; output?: any; errorText?: string };

const LABELS: Record<string, string> = {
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

/** Tool results: structuredContent on success, a JSON error in content[0].text on failure. */
function payload(out: any): any {
  if (out?.structuredContent) return out.structuredContent;
  try {
    return JSON.parse(out?.content?.[0]?.text);
  } catch {
    return out;
  }
}

function describeOutput(name: string, out: any): string {
  const data = payload(out);
  if (!data) return "";
  if (data.error) return `${data.error.code}: ${data.error.message}`;
  if (name === "search_restaurants") return `${data.results?.length ?? 0} restaurants match`;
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
