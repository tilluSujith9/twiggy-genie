"use client";
import { useChat } from "@ai-sdk/react";
import { getToolOrDynamicToolName, isToolUIPart } from "ai";
import { useCallback, useEffect, useRef, useState } from "react";
import { CartTicket, type CartView, type OrderView, type HostGroup } from "./CartTicket";
import { CourierFlyer, useCourier } from "./Courier";
import { artFor, type ArtId } from "./dishArt";
import { cuisineOfDish } from "./FoodArt";
import { ArtDefs, GenieStage, type Mood } from "./GenieArt";
import { Steps } from "./ToolTrace";
import { LocationPicker } from "./LocationPicker";
import { LangSwitch, MicButton, speak, type SpeechLang } from "./Voice";
import { NearYou } from "./NearYou";
import { activeOrder } from "./orders";
import { billAction, ideasFor, lastDishTurn, quickReplies, readTurn } from "./turn";
import { Blocks, ConfirmCard, DishCards } from "./TurnExtras";

type Profile = { name: string | null; address?: string | null; city: string; diet: string; allergens: string[]; budget: number | null };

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


export function Chat({ user }: { user: Profile }) {
  const { messages, sendMessage, status, error } = useChat();
  const [input, setInput] = useState("");
  const [lang, setLang] = useState<SpeechLang>("en-IN");
  // The dish whose Add was just tapped: its card says "Adding…" until the bill has it.
  const [adding, setAdding] = useState<string | null>(null);
  // Phones get a shorter hint so it fits beside the language, mic and Ask buttons.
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
  const [cart, setCart] = useState<CartView | null>(null);
  const [order, setOrder] = useState<OrderView | null>(null);
  const [mood, setMood] = useState<Mood>(null);
  const [stage, setStage] = useState<{ dish: ArtId; pop: number }>({ dish: "thali", pop: 0 });
  const courier = useCourier();
  const moodTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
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

  // While friends can add through a group link, keep the bill in step with them.
  const [groupOn, setGroupOn] = useState(false);
  const [group, setGroup] = useState<HostGroup>(null);
  const refreshGroup = useCallback(async () => {
    const res = await fetch("/api/group");
    if (!res.ok) return;
    const g = (await res.json()).group as HostGroup;
    setGroup(g);
    if (g) setGroupOn(true);
  }, []);
  useEffect(() => {
    void refreshGroup();
  }, [refreshGroup]);
  useEffect(() => {
    if (!groupOn) return;
    const t = setInterval(() => {
      void refreshCart();
      void refreshGroup();
    }, 5000);
    return () => clearInterval(t);
  }, [groupOn, refreshCart, refreshGroup]);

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

  // When Genie's turn ends, reread the bill, then let the tapped card show its quantity (or Add again
  // if Genie couldn't add it, e.g. a dish from another restaurant).
  useEffect(() => {
    if (busy || !adding) return;
    let live = true;
    void refreshCart().then(() => live && setAdding(null));
    return () => { live = false; };
  }, [busy, adding, refreshCart]);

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
  const turnsRead = messages.map((m) => (m.role === "assistant" ? readTurn(m.parts as never) : null));
  const cardsTurn = lastDishTurn(messages.map((m, i) => ({ role: m.role, dishCount: turnsRead[i]?.dishes.length ?? 0 })));
  const lastExtras = lastGenie ? readTurn(lastGenie.parts as never) : null;
  const placedNow = !!lastGenie?.parts.some((p) => isToolUIPart(p) && getToolOrDynamicToolName(p as never) === "place_order" && (p as { output?: { structuredContent?: { order_id?: string } } }).output?.structuredContent?.order_id);
  const latestPreview = !busy && messages[messages.length - 1]?.role === "assistant" ? lastExtras?.preview ?? null : null;
  const action = cart ? billAction(cart, latestPreview) : null;
  const firstShown = lastExtras?.dishes[0];
  useEffect(() => {
    if (firstShown) showDish(artFor({ name: firstShown.name, cuisine: cuisineOfDish(firstShown.name), diet_type: firstShown.diet_type }).id);
  }, [firstShown?.dish_id, showDish]); // eslint-disable-line react-hooks/exhaustive-deps

  // Suggestions are always there: starters before the first message, then replies that fit the last answer.
  const quick = messages.length === 0 ? ideasFor() : lastExtras && messages[messages.length - 1]?.role === "assistant" ? quickReplies({ dishes: lastExtras.dishes, preview: lastExtras.preview, placed: placedNow }) : [];

  function send(text: string) {
    if (!text.trim() || busy) return;
    void sendMessage({ text });
    setInput("");
  }
  const sayYes = (p: { high_value: boolean; over_budget?: boolean; cart: { total: number } }) =>
    send(p.high_value || p.over_budget ? `yes, I confirm the ₹${p.cart.total} total, place it` : "yes, place it");

  const first = user.name ? user.name.split(" ")[0] : "";
  return (
    <div className="gapp">
      <ArtDefs />
      <header className="gapp-head">
        <div className="gapp-brand">Twiggy Genie</div>
        <div className="gapp-links">
          <LocationPicker city={user.city} address={user.address ?? null} billFrom={cart?.items.length ? cart.restaurant_name : null} />
          <label className="read-aloud"><span className="read-label">Read replies aloud</span> <input type="checkbox" role="switch" className="switch" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} /></label>
          <a href="/account">Account</a>
        </div>
      </header>

      <div className="gapp-main">
        <section className="stage">
          <h1>What are you craving{first ? `, ${first}` : ""}?</h1>
          <ul className="profile" aria-label="What Genie knows about you">
            <li className="profile-diet">{DIET_LABEL[user.diet]}</li>
            {user.allergens.map((a) => <li key={a} className="profile-no">no {a}</li>)}
            {user.budget !== null && <li>under ₹{user.budget}</li>}
          </ul>
          <GenieStage dish={stage.dish} mood={mood} pop={stage.pop} />
        </section>

        <section className="chatbox" aria-label="Chat with Genie">
          <div className="chat-scroll" aria-live="polite">
            <p className="say say-genie">Hi{first ? ` ${first}` : ""}, I'm Genie. Tell me your mood, your budget or a dish, and I'll build the order with you. I already know your diet and allergies.</p>
            {messages.length === 0 && <NearYou onPick={send} />}
            {messages.map((m, idx) => {
              const extras = turnsRead[idx];
              const latest = idx === messages.length - 1 && !busy;
              const live = idx === messages.length - 1 && busy;
              const preview = extras?.preview;
              if (m.role === "user")
                return m.parts.map((part, i) => (part.type === "text" && part.text.trim() ? <p key={`${m.id}${i}`} className="say say-me">{part.text}</p> : null));
              return (
                <div key={m.id} className="genie-turn">
                  <Steps parts={m.parts.filter(isToolUIPart)} live={live} />
                  {m.parts.map((part, i) => (part.type === "text" && part.text.trim() ? <p key={i} className="say say-genie"><Rich text={part.text} /></p> : null))}
                  {extras && <Blocks blocks={extras.blocked} />}
                  {extras && (
                    <DishCards
                      dishes={extras.dishes}
                      active={idx === cardsTurn && !busy}
                      cart={cart}
                      pending={adding}
                      onQty={(d, q) => void editCart(d.dish_id, q)}
                      onAdd={(d, from) => {
                        setAdding(d.dish_id);
                        const art = artFor({ name: d.name, cuisine: cuisineOfDish(d.name), diet_type: d.diet_type }).id;
                        showDish(art);
                        flash("whirl");
                        courier.send({ art, dishId: d.dish_id, from });
                        send(`Add 1 x ${d.name} (${d.dish_id}) from ${d.restaurant_name}`);
                      }}
                    />
                  )}
                  {preview && <ConfirmCard preview={preview} active={latest} onConfirm={() => sayYes(preview)} onChange={() => inputRef.current?.focus()} />}
                </div>
              );
            })}
            {notes.map((n, i) => <p key={`n${i}`} className="status-note">{n}</p>)}
            {status === "submitted" && (
              <p className="say say-genie thinking" role="status" aria-label="Genie is cooking up a reply">
                <svg width="56" height="30" viewBox="0 0 56 30" fill="none" stroke="#1D5FA8" strokeWidth="5" strokeLinecap="round" aria-hidden="true">
                  <path className="a steam" d="M10 26q-7-6 0-12t0-10" /><path className="a steam s2" d="M28 26q-7-6 0-12t0-10" /><path className="a steam s3" d="M46 26q-7-6 0-12t0-10" />
                </svg>
              </p>
            )}
            {error && <p className="form-error" role="alert">Genie couldn't answer: {error.message.replace(/\.$/, "")}. Send your message again.</p>}
            <div ref={end} />
          </div>
          <div className="chat-foot">
            <div className="prompts">
              {!busy && quick.map((q) => (
                <button key={q} type="button" onClick={() => send(q)}>{q}</button>
              ))}
              <svg ref={courier.homeRef} viewBox="30 105 140 145" width="50" height="52" aria-hidden="true" className="courier-home" style={{ opacity: courier.away ? 0 : 1 }}>
                <g className="a bob"><use href="#ga-mini" width="200" height="250" /></g>
              </svg>
            </div>
            <form className="ask" onSubmit={(e) => (e.preventDefault(), send(input))}>
              <label htmlFor="msg" className="sr-only">Ask Genie for food</label>
              <input id="msg" ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} placeholder={listening ? (lang === "hi-IN" ? "सुन रहा हूँ… बोलकर ✕ दबाएँ" : "Listening… press ✕ when you're done") : lang === "hi-IN" ? (narrow ? "क्या खाएँगे?" : "जो खाने का मन हो, बताइए") : narrow ? "Ask me for anything" : "Ask me for whatever you're craving"} autoComplete="off" />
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

        {(cart?.items.length ?? 0) > 0 && (
          <a className="bill-peek" href="#bill">
            Bill: {cart!.items.reduce((n, it) => n + it.quantity, 0)} {cart!.items.reduce((n, it) => n + it.quantity, 0) === 1 ? "item" : "items"}, ₹{cart!.total}
          </a>
        )}
        <CartTicket
          group={group}
          onGroupStart={() => {
            setGroupOn(true);
            void refreshGroup();
          }}
          cart={cart}
          order={order}
          action={action}
          busy={busy}
          onAct={() => (action?.kind === "place" && latestPreview ? sayYes(latestPreview) : send("Show me the final total for my order"))}
          onEdit={editCart}
        />
      </div>
      <CourierFlyer flyRef={courier.flyRef} carry={courier.carry} />
    </div>
  );
}
