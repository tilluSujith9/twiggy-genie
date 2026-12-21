"use client";
import { useChat } from "@ai-sdk/react";
import { getToolOrDynamicToolName, isToolUIPart } from "ai";
import { useCallback, useEffect, useRef, useState } from "react";
import { CartTicket, type CartView, type OrderView } from "./CartTicket";
import { GenieMark } from "./GenieMark";
import { Steps } from "./ToolTrace";
import { MicButton, speak } from "./Voice";
import { NearYou } from "./NearYou";
import { activeOrder } from "./orders";
import { quickReplies, readTurn } from "./turn";
import { Blocks, ConfirmCard, DishCards } from "./TurnExtras";

type Profile = { name: string | null; city: string; diet: string; allergens: string[]; budget: number | null };

const DIET_LABEL: Record<string, string> = { veg: "Vegetarian", jain: "Jain", eggetarian: "Eggetarian", nonveg: "Non-veg" };
/** Renders the little Markdown models use in chat: **bold** and `code`. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((t, i) =>
        t.startsWith("**") ? <strong key={i}>{t.slice(2, -2)}</strong> : t.startsWith("`") ? <code key={i}>{t.slice(1, -1)}</code> : t,
      )}
    </>
  );
}

const IDEAS = ["Something spicy under ₹300, here in 30 minutes", "Jain thali for two", "Kuch meetha chahiye, dairy-free"];

export function Chat({ user }: { user: Profile }) {
  const { messages, sendMessage, status, error } = useChat();
  const [input, setInput] = useState("");
  const [cart, setCart] = useState<CartView | null>(null);
  const [order, setOrder] = useState<OrderView | null>(null);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const [readAloud, setReadAloud] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = status === "submitted" || status === "streaming";

  const refreshCart = useCallback(async () => {
    const res = await fetch("/api/cart");
    if (res.ok) setCart((await res.json()).cart);
  }, []);

  useEffect(() => {
    void refreshCart();
    // Pick up an order still on its way, so a reload doesn't lose tracking.
    void fetch("/api/orders")
      .then((r) => (r.ok ? r.json() : { orders: [] }))
      .then((j: { orders: OrderView[] }) => setOrder((cur) => cur ?? activeOrder(j.orders)))
      .catch(() => {});
  }, [refreshCart]);

  // Direct edits from the ticket go through the same server rules as Genie's tool calls.
  const editCart = useCallback(
    async (dishId: string | null, quantity: number) => {
      const res = dishId
        ? await fetch("/api/cart", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ dish_id: dishId, quantity }) })
        : await fetch("/api/cart", { method: "DELETE" });
      if (res.ok) setCart((await res.json()).cart);
      else {
        const message = ((await res.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message;
        setNotes((n) => [...n, message ?? "Couldn't change the cart. Try again."]);
      }
    },
    [],
  );

  // Refresh the ticket whenever a tool finishes; follow any order Genie places.
  const toolOutputs = messages.flatMap((m) => m.parts.filter((p) => isToolUIPart(p) && p.state === "output-available"));
  useEffect(() => {
    void refreshCart();
    const placed = [...toolOutputs].reverse().find((p) => getToolOrDynamicToolName(p as never) === "place_order");
    const data = (placed as any)?.output?.structuredContent;
    if (data?.order_id && data.order_id !== order?.order_id) setOrder(data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolOutputs.length]);

  // Live tracking: the server pushes each status change (SSE).
  useEffect(() => {
    if (!order?.order_id) return;
    const source = new EventSource(`/api/orders/${order.order_id}/stream`);
    let last = "";
    source.onmessage = (e) => {
      const next = JSON.parse(e.data) as OrderView;
      setOrder(next);
      if (next.status !== last && last) setNotes((n) => [...n, `Order ${next.order_id}: ${next.status.replace(/_/g, " ").toLowerCase()}`]);
      last = next.status;
      if (next.status === "DELIVERED" || next.status === "CANCELLED") source.close();
    };
    return () => source.close();
  }, [order?.order_id]);

  // Block body on purpose: newer browsers return a Promise from scrollIntoView, and React would call it as a cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, notes]);

  // Read Genie's finished reply aloud when the user turned that on.
  useEffect(() => {
    if (!readAloud || status !== "ready") return;
    const last = messages[messages.length - 1];
    if (last?.role !== "assistant") return;
    const text = last.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
    if (text) speak(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const [listening, setListening] = useState(false);

  const lastGenie = [...messages].reverse().find((m) => m.role === "assistant");
  const lastExtras = lastGenie ? readTurn(lastGenie.parts as never) : null;
  const placedNow = !!lastGenie?.parts.some((p) => isToolUIPart(p) && getToolOrDynamicToolName(p as never) === "place_order" && (p as { output?: { structuredContent?: { order_id?: string } } }).output?.structuredContent?.order_id);
  const quick = lastExtras && messages[messages.length - 1]?.role === "assistant" ? quickReplies({ dishes: lastExtras.dishes, preview: lastExtras.preview, placed: placedNow }) : [];

  function send(text: string) {
    if (!text.trim() || busy) return;
    void sendMessage({ text });
    setInput("");
  }

  return (
    <div className="genie">
      <header className="genie-head">
        <div className="genie-title">
          <h1><GenieMark size={36} busy={busy} /> Genie</h1>
          <div className="genie-links">
          <label className="read-aloud"><input type="checkbox" role="switch" className="switch" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} /> <span className="read-label">Read replies aloud</span></label>
          <a href="/account">Account</a>
          </div>
        </div>
        <ul className="profile" aria-label="What Genie knows about you">
          <li className="profile-diet">{DIET_LABEL[user.diet]}</li>
          {user.allergens.map((a) => <li key={a} className="profile-no">no {a}</li>)}
          {user.budget !== null && <li>under ₹{user.budget}</li>}
          <li>{user.city[0].toUpperCase() + user.city.slice(1)}</li>
        </ul>
      </header>

      <main className="thread" aria-live="polite">
        {messages.length === 0 && (
          <div className="empty">
            <p>What are you in the mood for{user.name ? `, ${user.name.split(" ")[0]}` : ""}?</p>
            <div className="ideas">
              {IDEAS.map((i) => (
                <button key={i} onClick={() => send(i)}>{i}</button>
              ))}
            </div>
            <NearYou onPick={send} />
          </div>
        )}
        {messages.map((m, idx) => {
          const extras = m.role === "assistant" ? readTurn(m.parts as never) : null;
          const latest = idx === messages.length - 1 && !busy;
          const live = idx === messages.length - 1 && busy;
          const preview = extras?.preview;
          if (m.role === "user")
            return (
              <div key={m.id} className="turn turn-user">
                {m.parts.map((part, i) => (part.type === "text" && part.text.trim() ? <p key={i} className="bubble">{part.text}</p> : null))}
              </div>
            );
          return (
            <div key={m.id} className="turn turn-assistant">
              <GenieMark size={30} busy={live} />
              <div className="turn-body">
              <Steps parts={m.parts.filter(isToolUIPart)} live={live} />
              {m.parts.map((part, i) => (part.type === "text" && part.text.trim() ? <p key={i} className="bubble"><Rich text={part.text} /></p> : null))}
              {extras && <Blocks blocks={extras.blocked} />}
              {extras && <DishCards dishes={extras.dishes} active={latest} onAdd={(d) => send(`Add 1 x ${d.name} (${d.dish_id}) from ${d.restaurant_name}`)} />}
              {preview && (
                <ConfirmCard
                  preview={preview}
                  active={latest}
                  onConfirm={() => send(preview.high_value || preview.over_budget ? `yes, I confirm the ₹${preview.cart.total} total, place it` : "yes, place it")}
                  onChange={() => inputRef.current?.focus()}
                />
              )}
              </div>
            </div>
          );
        })}
        {notes.map((n, i) => (
          <p key={`n${i}`} className="status-note">{n}</p>
        ))}
        {status === "submitted" && <p className="thinking"><GenieMark size={30} busy /><span className="steam" aria-hidden="true"><i /><i /><i /></span>Genie is checking the kitchen…</p>}
        {error && <p className="form-error" role="alert">Genie couldn't answer: {error.message.replace(/\.$/, "")}. Send your message again.</p>}
        <div ref={end} />
      </main>

      {!busy && quick.length > 0 && (
        <div className="quick" aria-label="Quick replies">
          {quick.map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}
        </div>
      )}
      <form className="composer" onSubmit={(e) => (e.preventDefault(), send(input))}>
        <label htmlFor="msg" className="sr-only">Message Genie</label>
        <input id="msg" ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} placeholder={listening ? "Listening… press ✕ when you're done" : "Ask for a dish, a cuisine or a mood"} autoComplete="off" />
        <MicButton
          typed={input}
          onText={(t) => {
            setListening(true);
            setInput(t);
          }}
          onStop={() => {
            setListening(false);
            inputRef.current?.focus();
          }}
          disabled={busy}
        />
        <button className="primary" disabled={busy || !input.trim()}>Send</button>
      </form>

      <CartTicket cart={cart} order={order} open={ticketOpen} onToggle={() => setTicketOpen((o) => !o)} onEdit={editCart} />
    </div>
  );
}
