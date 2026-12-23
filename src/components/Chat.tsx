"use client";
import { useChat } from "@ai-sdk/react";
import { getToolOrDynamicToolName, isToolUIPart } from "ai";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BillSync, type BillCart, type KnownDish } from "./bill";
import { CartTicket, type HostGroup, type OrderView } from "./CartTicket";
import { CourierFlyer, useCourier } from "./Courier";
import { artFor, type ArtId } from "./dishArt";
import { cuisineOfDish } from "./FoodArt";
import { ArtDefs, GenieStage, type Mood } from "./GenieArt";
import { Steps } from "./ToolTrace";
import { LocationPicker } from "./LocationPicker";
import { LangSwitch, MicButton, speak, type SpeechLang } from "./Voice";
import { NearYou, type Place } from "./NearYou";
import { Preferences, DIET_LABEL, type Prefs } from "./Preferences";
import { billAction, cardsReady, ideasFor, lastDishTurn, quickReplies, readTurn, type DishCard, type Preview, liveLabel, orderStage } from "./turn";
import { Blocks, ConfirmCard, DishCards, OrderCard, PlaceCards } from "./TurnExtras";
import { TopPicks } from "./TopPicks";

type Profile = { name: string | null; address?: string | null; city: string; diet: string; allergens: string[]; budget: number | null };
type Initial = { cart: BillCart; order: OrderView | null; group: HostGroup; places: Place[] };
type NoteAction = { label: string; run: () => void | Promise<void> };
/** A line from the app itself in the conversation (an order placed, a refused change), shown where it happened. */
type Note = { id: number; at: number; text: string; tone?: "ok" | "warn"; actions?: NoteAction[] };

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

const emptyCart = (budget: number | null): BillCart => ({ restaurant_name: null, items: [], subtotal: 0, delivery_fee: 30, total: 0, eta_minutes: null, budget, over_budget: false });

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message ?? "Something went wrong. Try again.");
  return body as T;
}
const jsonInit = (method: string, body?: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

export function Chat({ user, initial }: { user: Profile; initial: Initial }) {
  const { messages, sendMessage, status, error } = useChat();
  const [input, setInput] = useState("");
  const [lang, setLang] = useState<SpeechLang>("en-IN");
  const [profile, setProfile] = useState<Profile>(user);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 520px)");
    const on = () => setNarrow(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  useEffect(() => {
    if (localStorage.getItem("twiggy-mic-lang") === "hi-IN") setLang("hi-IN");
  }, []);

  // ── Notes from the app, placed in the conversation where they happened ──
  const [notes, setNotes] = useState<Note[]>([]);
  const noteId = useRef(0);
  const messageCount = useRef(0);
  messageCount.current = messages.length;
  const addNote = useCallback((text: string, opts: { tone?: Note["tone"]; actions?: NoteAction[] } = {}) => {
    const id = ++noteId.current;
    setNotes((n) => [...n, { id, at: messageCount.current, text, ...opts }]);
    return id;
  }, []);
  const addedNote = useRef<number | null>(null);
  const dropNote = useCallback((id: number) => setNotes((n) => n.filter((x) => x.id !== id)), []);

  // ── The bill: taps show at once, the server catches up (see bill.ts) ──
  const [cart, setCart] = useState<BillCart>(initial.cart);
  const known = useRef(new Map<string, KnownDish>());
  const sync = useMemo(
    () =>
      new BillSync({
        known: known.current,
        onChange: setCart,
        onError: (_dish, message) => addNote(message, { tone: "warn" }),
        send: async (op) => (await call<{ cart: BillCart }>("/api/cart", jsonInit(op.method, { dish_id: op.dish_id, quantity: op.quantity }))).cart,
      }),
    [addNote],
  );
  useEffect(() => sync.setServer(initial.cart), [sync]); // eslint-disable-line react-hooks/exhaustive-deps
  for (const i of cart.items) if (!known.current.has(i.dish_id) && cart.restaurant_name) known.current.set(i.dish_id, { dish_id: i.dish_id, name: i.name, price: i.price ?? Math.round(i.line_total / i.quantity), restaurant_name: cart.restaurant_name });

  const refreshCart = useCallback(async () => {
    const res = await fetch("/api/cart");
    if (res.ok) sync.setServer((await res.json()).cart);
  }, [sync]);

  const [order, setOrder] = useState<OrderView | null>(initial.order);
  const [mood, setMood] = useState<Mood>(null);
  const [stage, setStage] = useState<{ dish: ArtId; pop: number }>({ dish: "thali", pop: 0 });
  const courier = useCourier();
  const moodTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [readAloud, setReadAloud] = useState(false);
  // Phones: the bill slides up as a sheet over the chat instead of sitting below it
  const [billOpen, setBillOpen] = useState(false);
  useEffect(() => {
    if (!billOpen) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setBillOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [billOpen]);
  const end = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = status === "submitted" || status === "streaming";

  // While friends can add through a group link, keep the bill in step with them.
  const [groupOn, setGroupOn] = useState(!!initial.group);
  const [group, setGroup] = useState<HostGroup>(initial.group);
  const refreshGroup = useCallback(async () => {
    const res = await fetch("/api/group");
    if (!res.ok) return;
    const g = (await res.json()).group as HostGroup;
    setGroup(g);
    if (g) setGroupOn(true);
  }, []);
  useEffect(() => {
    if (!groupOn) return;
    const t = setInterval(() => {
      if (!sync.pending()) void refreshCart();
      void refreshGroup();
    }, 5000);
    return () => clearInterval(t);
  }, [groupOn, refreshCart, refreshGroup, sync]);

  // Genie's tools change the bill on the server: reread it when one finishes, and follow any order it places.
  const toolOutputs = messages.flatMap((m) => m.parts.filter((p) => isToolUIPart(p) && p.state === "output-available"));
  useEffect(() => {
    if (!toolOutputs.length) return;
    void refreshCart();
    const placed = [...toolOutputs].reverse().find((p) => getToolOrDynamicToolName(p as never) === "place_order");
    const data = (placed as { output?: { structuredContent?: OrderView } } | undefined)?.output?.structuredContent;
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
      // The bill shows every step live; the chat only mentions the moments that matter.
      if (next.status !== last && last) {
        if (next.status === "OUT_FOR_DELIVERY") addNote(`Your order from ${next.restaurant_name} is on its way.`, { tone: "ok" });
        if (next.status === "DELIVERED") addNote(`Delivered. Enjoy your food!`, { tone: "ok" });
        if (next.status === "CANCELLED") addNote(`Order ${next.order_id} was cancelled.`, { tone: "warn" });
      }
      last = next.status;
      if (next.status === "DELIVERED" || next.status === "CANCELLED") source.close();
    };
    return () => source.close();
  }, [order?.order_id, addNote]);

  // Block body on purpose: newer browsers return a Promise from scrollIntoView, and React would call it as a cleanup.
  // Only once there's a conversation: on arrival the greeting and nearby restaurants stay in view.
  useEffect(() => {
    if (!messages.length && !notes.length) return;
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, notes.length]);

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

  // The genie ponders while Genie works, cheers when the answer lands, and whirls when a dish is added.
  const flash = useCallback((m: Mood) => {
    clearTimeout(moodTimer.current);
    setMood(m);
    moodTimer.current = setTimeout(() => setMood(null), 1100);
  }, []);
  const wasBusy = useRef(false);
  useEffect(() => {
    if (busy) {
      clearTimeout(moodTimer.current);
      setMood("think");
    } else if (wasBusy.current) flash("cheer");
    wasBusy.current = busy;
  }, [busy, flash]);
  const showDish = useCallback((id: ArtId) => setStage((s) => (s.dish === id ? s : { dish: id, pop: s.pop + 1 })), []);

  const lastGenie = [...messages].reverse().find((m) => m.role === "assistant");
  // Each reply is read with the message that asked for it ("different restaurant" gets restaurant cards).
  const askedBefore = (idx: number) => {
    const m = messages.slice(0, idx).reverse().find((x) => x.role === "user");
    return m ? m.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ") : "";
  };
  const turnsRead = messages.map((m, i) => (m.role === "assistant" ? readTurn(m.parts as never, askedBefore(i)) : null));
  const cardsTurn = lastDishTurn(messages.map((m, i) => ({ role: m.role, dishCount: (turnsRead[i]?.dishes.length ?? 0) + (turnsRead[i]?.places.length ?? 0) })));
  const lastExtras = lastGenie ? turnsRead[messages.lastIndexOf(lastGenie)] : null;
  const placedNow = !!lastGenie?.parts.some((p) => isToolUIPart(p) && getToolOrDynamicToolName(p as never) === "place_order" && (p as { output?: { structuredContent?: { order_id?: string } } }).output?.structuredContent?.order_id);
  // While Genie works, one line on what it's doing ("Looking for pav bhaji near you…").
  const working = busy && messages[messages.length - 1]?.role === "assistant" ? liveLabel(messages[messages.length - 1].parts as never) : null;
  const genie = !busy && messages[messages.length - 1]?.role === "assistant" ? lastExtras?.preview ?? null : null;
  const firstShown = busy ? undefined : lastExtras?.dishes[0];
  useEffect(() => {
    if (firstShown) showDish(artFor({ name: firstShown.name, cuisine: cuisineOfDish(firstShown.name), diet_type: firstShown.diet_type }).id);
  }, [firstShown?.dish_id, showDish]); // eslint-disable-line react-hooks/exhaustive-deps
  for (const t of turnsRead) for (const d of [...(t?.dishes ?? []), ...(t?.places.flatMap((p) => p.picks) ?? [])]) if (!known.current.has(d.dish_id)) known.current.set(d.dish_id, { dish_id: d.dish_id, name: d.name, price: d.price, restaurant_name: d.restaurant_name });

  // ── Checkout, direct: a preview from the server (or Genie's own), then the user's yes for exactly that total ──
  const [checkout, setCheckout] = useState<Preview | null>(null);
  const [paying, setPaying] = useState<"" | "review" | "place">("");
  const action = billAction(cart, [checkout, genie]);

  async function review() {
    if (addedNote.current !== null) (dropNote(addedNote.current), (addedNote.current = null));
    setPaying("review");
    try {
      await sync.idle();
      setCheckout(await call<Preview>("/api/orders/preview", jsonInit("POST")));
    } catch (e) {
      addNote((e as Error).message, { tone: "warn" });
    } finally {
      setPaying("");
    }
  }

  async function place(p: Preview) {
    setPaying("place");
    try {
      await sync.idle();
      const { order: placed } = await call<{ order: OrderView }>("/api/orders", jsonInit("POST", { confirmation_id: p.confirmation_id, confirm_high_value: p.high_value || undefined, confirm_over_budget: p.over_budget || undefined }));
      setOrder(placed);
      setCheckout(null);
      sync.reset(emptyCart(profile.budget));
      flash("cheer");
      if (addedNote.current !== null) (dropNote(addedNote.current), (addedNote.current = null));
      addNote(`Order placed with ${placed.restaurant_name}: ₹${placed.total}.`, { tone: "ok" });
    } catch (e) {
      setCheckout(null);
      addNote(`${(e as Error).message} Review the bill and try again.`, { tone: "warn" });
    } finally {
      setPaying("");
    }
  }

  async function clearBill() {
    sync.reset(emptyCart(profile.budget));
    setCheckout(null);
    try {
      sync.setServer((await call<{ cart: BillCart }>("/api/cart", jsonInit("DELETE"))).cart);
    } catch (e) {
      addNote((e as Error).message, { tone: "warn" });
      void refreshCart();
    }
  }

  // ── Adding from a card: straight onto the bill, no Genie turn ──
  function addDish(d: DishCard, from: Element | null) {
    known.current.set(d.dish_id, { dish_id: d.dish_id, name: d.name, price: d.price, restaurant_name: d.restaurant_name });
    if (cart.items.length && cart.restaurant_name && cart.restaurant_name !== d.restaurant_name) {
      const from_ = cart.restaurant_name;
      const id = addNote(`Your bill is from ${from_}, and one bill takes dishes from one restaurant.`, {
        tone: "warn",
        actions: [
          { label: `Start a new bill with ${d.name}`, run: async () => { dropNote(id); await clearBill(); sync.set(d.dish_id, 1); } },
          { label: `Keep my ${from_} bill`, run: () => dropNote(id) },
        ],
      });
      return;
    }
    const art = artFor({ name: d.name, cuisine: cuisineOfDish(d.name), diet_type: d.diet_type }).id;
    showDish(art);
    flash("whirl");
    courier.send({ art, dishId: d.dish_id, from });
    const have = cart.items.find((i) => i.dish_id === d.dish_id)?.quantity ?? 0;
    sync.set(d.dish_id, have + 1);
    // The next step sits right where they tapped: one note, replaced on each add.
    if (addedNote.current !== null) dropNote(addedNote.current);
    const id = addNote(`Added ${d.name} to your bill.`, { tone: "ok", actions: [{ label: "Review my order", run: () => { dropNote(id); addedNote.current = null; void review(); } }] });
    addedNote.current = id;
  }

  // ── Preferences, edited from the top of the chat ──
  async function savePrefs(next: Prefs): Promise<string | null> {
    const before = profile;
    setProfile((p) => ({ ...p, ...next }));
    try {
      const { user: u } = await call<{ user: Profile }>("/api/profile", jsonInit("PUT", { diet: next.diet, allergens: next.allergens, city: before.city, budget: next.budget ?? undefined, address: before.address ?? undefined, name: before.name ?? undefined }));
      setProfile((p) => ({ ...p, diet: u.diet, allergens: u.allergens, budget: u.budget }));
      await refreshCart();
      const { conflicts } = await call<{ conflicts: { dish_id: string; name: string; message: string }[] }>("/api/cart/check");
      if (conflicts.length) {
        const id = addNote(`${conflicts.map((c) => c.message).join(" ")} It can't be ordered with your new preferences.`, {
          tone: "warn",
          actions: [{ label: conflicts.length === 1 ? `Remove ${conflicts[0].name}` : "Remove them", run: () => { dropNote(id); conflicts.forEach((c) => sync.set(c.dish_id, 0)); } }],
        });
      } else {
        addNote(`Saved: ${[DIET_LABEL[u.diet] ?? u.diet, ...u.allergens.map((a) => `no ${a}`), u.budget ? `under ₹${u.budget}` : "no budget limit"].join(", ")}. Genie uses this from your next message.`, { tone: "ok" });
      }
      return null;
    } catch (e) {
      setProfile(before);
      return (e as Error).message;
    }
  }

  // Suggestions are always there: starters before the first message, then replies that fit the last answer.
  const quick = messages.length === 0 ? ideasFor() : lastExtras && messages[messages.length - 1]?.role === "assistant" ? quickReplies({ dishes: lastExtras.dishes, preview: lastExtras.preview, placed: placedNow }) : [];

  function send(text: string) {
    if (!text.trim() || busy) return;
    void sendMessage({ text });
    setInput("");
  }
  // Suggestions that are plain actions run at once; the rest are a question for Genie.
  function onQuick(q: string) {
    const first = lastExtras?.dishes[0];
    if ((q === "The first one" || q === "Add it") && first) return addDish(first, document.querySelector(".tile .tile-pic"));
    if (q === "Make it two" && cart.items.length === 1) return sync.set(cart.items[0].dish_id, 2);
    send(q);
  }

  const first = profile.name ? profile.name.split(" ")[0] : "";
  const notesAt = (at: number) =>
    notes.filter((n) => n.at === at).map((n) => (
      <div key={`n${n.id}`} className={`status-note ${n.tone ? `note-${n.tone}` : ""}`} role={n.tone === "warn" ? "alert" : "status"}>
        <p>{n.text}</p>
        {n.actions && (
          <div className="note-actions">
            {n.actions.map((a) => <button key={a.label} type="button" onClick={() => void a.run()}>{a.label}</button>)}
          </div>
        )}
      </div>
    ));

  return (
    <div className="gapp">
      <ArtDefs />
      <header className="gapp-head">
        <div className="gapp-brand">Twiggy Genie</div>
        <div className="gapp-links">
          <LocationPicker
            city={profile.city}
            address={profile.address ?? null}
            billFrom={cart.items.length ? cart.restaurant_name : null}
            onSaved={(u) => {
              setProfile((p) => ({ ...p, city: u.city, address: u.address }));
              setCheckout(null);
              void refreshCart();
            }}
          />
          <label className="read-aloud" title="Read Genie's replies aloud">
            <svg className="read-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            <span className="read-label">Read replies aloud</span>
            <span className="read-short">Read aloud</span>
            <input aria-label="Read Genie's replies aloud" type="checkbox" role="switch" className="switch" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} /></label>
          <a href="/account" className="acct-link" aria-label="Account"><svg className="acct-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="8.5" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M4 20.5c1.6-4 4.6-6 8-6s6.4 2 8 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg><span className="acct-text">Account</span></a>
        </div>
      </header>

      <div className="gapp-main">
        <section className="stage">
          <h1>What are you craving{first ? `, ${first}` : ""}?</h1>
          <Preferences prefs={{ diet: profile.diet, allergens: profile.allergens, budget: profile.budget }} onSave={savePrefs} />
        </section>

        <section className="chatbox" aria-label="Chat with Genie">
          <div className="chat-scroll" aria-live="polite">
            <p className="say say-genie">Hi{first ? ` ${first}` : ""}, I&apos;m Genie. Tell me your mood, your budget or a dish, and I&apos;ll build the order with you. I already know your diet and allergies.</p>
            {messages.length === 0 && <TopPicks cart={cart} onAdd={addDish} onQty={(d, q) => sync.set(d.dish_id, q)} />}
            {messages.length === 0 && <NearYou key={profile.city} onPick={send} initial={profile.city === user.city ? initial.places : undefined} />}
            {notesAt(0)}
            {messages.map((m, idx) => {
              const extras = turnsRead[idx];
              const latest = idx === messages.length - 1 && !busy;
              const live = idx === messages.length - 1 && busy;
              const preview = extras?.preview;
              const body =
                m.role === "user" ? (
                  m.parts.map((part, i) => (part.type === "text" && part.text.trim() ? <p key={`${m.id}${i}`} className="say say-me">{part.text}</p> : null))
                ) : (
                  <div key={m.id} className="genie-turn">
                    <Steps parts={m.parts.filter(isToolUIPart)} live={live} />
                    {m.parts.map((part, i) => (part.type === "text" && part.text.trim() ? <p key={i} className="say say-genie"><Rich text={part.text} /></p> : null))}
                    {extras && <Blocks blocks={extras.blocked} />}
                    {extras && cardsReady({ isLast: idx === messages.length - 1, busy }) && <PlaceCards places={extras.places} active={idx === cardsTurn || !busy} cart={cart} onQty={(d, q) => sync.set(d.dish_id, q)} onAdd={addDish} onMenu={(p) => send(`Show me the menu at ${p.name}`)} />}
                    {extras && cardsReady({ isLast: idx === messages.length - 1, busy }) && <DishCards dishes={extras.dishes} active={idx === cardsTurn || !busy} cart={cart} onQty={(d, q) => sync.set(d.dish_id, q)} onAdd={addDish} />}
                    {preview && <ConfirmCard preview={preview} active={latest && !paying} onConfirm={() => void place(preview)} onChange={() => inputRef.current?.focus()} />}
                  </div>
                );
              return (
                <Fragment key={m.id}>
                  {body}
                  {notesAt(idx + 1)}
                </Fragment>
              );
            })}
            {(status === "submitted" || working) && (
              <p className="say say-genie thinking" role="status" aria-label={working ?? "Genie is cooking up a reply"}>
                <svg width="56" height="30" viewBox="0 0 56 30" fill="none" stroke="#FFB627" strokeWidth="5" strokeLinecap="round" aria-hidden="true">
                  <path className="a steam" d="M10 26q-7-6 0-12t0-10" /><path className="a steam s2" d="M28 26q-7-6 0-12t0-10" /><path className="a steam s3" d="M46 26q-7-6 0-12t0-10" />
                </svg>
                <span className="thinking-text">{working ?? "Thinking…"}</span>
              </p>
            )}
            {order && (order.order_id !== initial.order?.order_id || orderStage(order.status).live) && <OrderCard order={order} celebrate={order.order_id !== initial.order?.order_id} />}
            {error && <p className="form-error" role="alert">Genie couldn&apos;t answer: {error.message.replace(/\.$/, "")}. Send your message again.</p>}
            <div ref={end} />
          </div>
          <div className="chat-foot">
            {cart.items.length > 0 && (
              <a className="bill-bar" href="#bill" aria-expanded={billOpen} onClick={(e) => (e.preventDefault(), setBillOpen(true))}>
                <span>{cart.items.reduce((n, it) => n + it.quantity, 0)} {cart.items.reduce((n, it) => n + it.quantity, 0) === 1 ? "item" : "items"} from {cart.restaurant_name}</span>
                <strong key={cart.total} className="bump">₹{cart.total}</strong>
                <span className="bill-bar-go">{action?.kind === "place" ? "Place order" : "View bill"}</span>
              </a>
            )}
            <div className="prompts">
              {!busy && quick.map((q) => (
                <button key={q} type="button" onClick={() => onQuick(q)}>{q}</button>
              ))}
              <svg ref={courier.homeRef} viewBox="30 105 140 145" width="50" height="52" aria-hidden="true" className="courier-home" style={{ opacity: courier.away ? 0 : 1 }}>
                <g className="a bob"><use href="#ga-mini" width="200" height="250" /></g>
              </svg>
            </div>
            <form className="ask" onSubmit={(e) => (e.preventDefault(), send(input))}>
              <label htmlFor="msg" className="sr-only">Ask Genie for food</label>
              <input id="msg" ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} placeholder={listening ? (lang === "hi-IN" ? "सुन रहा हूँ… बोलकर ✕ दबाएँ" : "Listening… press ✕ when you're done") : lang === "hi-IN" ? (narrow ? "क्या खाएँगे?" : "जो खाने का मन हो, बताइए") : "Ask me for anything"} autoComplete="off" />
              <LangSwitch
                lang={lang}
                disabled={listening}
                onChange={(l) => {
                  setLang(l);
                  localStorage.setItem("twiggy-mic-lang", l);
                }}
              />
              <MicButton
                lang={lang}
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
              <button className="ask-go" disabled={busy || !input.trim()}>Ask</button>
            </form>
          </div>
        </section>

        {billOpen && <div className="bill-scrim" onClick={() => setBillOpen(false)} aria-hidden="true" />}
        <div className="bill-col">
        <GenieStage dish={stage.dish} mood={mood} pop={stage.pop} />
        <CartTicket
          open={billOpen}
          onClose={() => setBillOpen(false)}
          group={group}
          onGroupStart={() => {
            setGroupOn(true);
            void refreshGroup();
          }}
          cart={cart}
          order={order}
          action={action}
          paying={paying}
          onAct={() => {
            if (action?.kind === "place") void place(action.preview);
            else void review();
          }}
          onEdit={(dishId, q) => {
            setCheckout(null);
            if (dishId) sync.set(dishId, q);
            else void clearBill();
          }}
        />
        </div>
      </div>
      <CourierFlyer flyRef={courier.flyRef} carry={courier.carry} />
    </div>
  );
}
