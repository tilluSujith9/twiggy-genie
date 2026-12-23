"use client";
import { useRouter } from "next/navigation";
import { FoodParade } from "@/components/FoodParade";
import { useEffect, useState } from "react";
import { ArtDefs, GenieStage } from "@/components/GenieArt";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "tree nut", "dairy", "gluten", "egg", "soy", "shellfish", "sesame"];
const DIETS = [
  ["veg", "Vegetarian"],
  ["jain", "Jain"],
  ["eggetarian", "Eggetarian"],
  ["nonveg", "Non-veg"],
] as const;

/** The example conversation plays out: the ask, Genie typing, its answer, the button, then a pause. */
function DemoChat() {
  const [step, setStep] = useState(4);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Steps 1-4 (ask, typing, answer, button); the last one holds, then the ask starts again.
    const waits: Record<number, number> = { 1: 1200, 2: 1100, 3: 1200, 4: 4500 };
    let at = 1;
    let timer = 0;
    const next = () => {
      setStep(at);
      timer = window.setTimeout(() => { at = at === 4 ? 1 : at + 1; next(); }, waits[at]);
    };
    next();
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="demo" aria-label="Example conversation">
      {step >= 1 && <p className="demo-user">Something spicy under ₹300, no peanuts</p>}
      {step === 2 && <p className="demo-typing" aria-hidden="true"><i /><i /><i /></p>}
      {step >= 3 && <p className="demo-genie">Pav Bhaji (Combo) from Urban Co 37: hot, veg, peanut-free, ₹170 + ₹30 delivery. Shall I place it?</p>}
      {step >= 4 && <p className="demo-confirm"><span>Place order ₹200</span></p>}
    </div>
  );
}

/** Sign-up's extra fields fold open and shut; while shut they're disabled, so they're neither sent nor tabbable. */
function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div className="fold" data-open={open}>
      <fieldset className="fold-inner" disabled={!open} aria-hidden={!open}>{children}</fieldset>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "form" | "guest" | "google">("");
  const [showPw, setShowPw] = useState(false);
  const [errorKey, setErrorKey] = useState(0); // replays the shake on each new error
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    void fetch("/api/auth/providers").then((r) => r.json()).then((p) => setGoogle(!!p.google)).catch(() => {});
    if (new URLSearchParams(window.location.search).get("error") === "google") {
      setError("Google sign-in didn't finish. Try again, or use your email.");
      setErrorKey((k) => k + 1);
    }
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy("form");
    setError("");
    const f = new FormData(e.currentTarget);
    const body =
      mode === "login"
        ? { email: f.get("email"), password: f.get("password") }
        : {
            email: f.get("email"),
            password: f.get("password"),
            profile: {
              name: f.get("name") || undefined,
              address: f.get("address") || undefined,
              city: f.get("city"),
              diet: f.get("diet"),
              allergens: f.getAll("allergens"),
              budget: f.get("budget") ? Number(f.get("budget")) : undefined,
            },
          };
    const res = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return leaveFor("/genie");
    setBusy("");
    fail((await res.json().catch(() => null))?.error?.message);
  }

  // Signed in: the page lifts away while the chat loads, so the move feels like one motion.
  function leaveFor(path: string) {
    router.prefetch(path);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(".auth")?.classList.add("is-leaving");
    setTimeout(() => router.push(path), reduce ? 0 : 320);
  }

  async function tryAsGuest() {
    setBusy("guest");
    setError("");
    const res = await fetch("/api/auth/guest", { method: "POST" });
    if (res.ok) return leaveFor("/genie");
    setBusy("");
    fail((await res.json().catch(() => null))?.error?.message);
  }

  function fail(message?: string) {
    setError(message ?? "Something went wrong. Try again.");
    setErrorKey((k) => k + 1);
  }

  return (
    <main className="auth">
      <section className="auth-intro">
        <ArtDefs />
        <div className="auth-copy">
          <h1 className="kinetic" aria-label="Twiggy Genie">
            {["Twiggy", "Genie"].map((word, w) => (
              <span key={word} className="kinetic-word" aria-hidden="true">
                {[...word].map((c, i) => <span key={i} style={{ "--i": w * 7 + i } as React.CSSProperties}>{c}</span>)}
              </span>
            ))}
          </h1>
          <p>Tell Genie what you feel like eating. It knows your diet and allergies, and it never orders without your yes.</p>
        </div>
        <DemoChat />
      </section>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-genie"><GenieStage dish="pavbhaji" mood={null} pop={0} /></div>
        <button type="button" className="auth-guest" onClick={tryAsGuest} disabled={!!busy}>
          {busy === "guest" ? "Starting your table…" : "Try it now, no sign-up"}
          <span>As a guest: vegetarian, allergic to peanuts, in Bengaluru</span>
        </button>
        {google && (
          <a className="auth-google" href="/api/auth/google" onClick={() => setBusy("google")} aria-disabled={!!busy}>
            <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
            {busy === "google" ? "Opening Google…" : "Continue with Google"}
          </a>
        )}
        <p className="auth-or"><span>or use your account</span></p>
        <div className="auth-tabs slide" role="tablist" data-mode={mode}>
          <span className="auth-tab-pill" aria-hidden="true" />
          <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => { setMode("login"); setError(""); }}>Log in</button>
          <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => { setMode("signup"); setError(""); }}>Create account</button>
        </div>
        <Fold open={mode === "signup"}>
          <label>Name<input name="name" autoComplete="name" /></label>
        </Fold>
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password
          <span className="pw">
            <input name="password" type={showPw ? "text" : "password"} required minLength={mode === "signup" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "signup" ? "At least 8 characters" : undefined} />
            <button type="button" className="pw-toggle" onClick={() => setShowPw(!showPw)} aria-pressed={showPw} aria-label={showPw ? "Hide password" : "Show password"}>{showPw ? "Hide" : "Show"}</button>
          </span>
        </label>
        <Fold open={mode === "signup"}>
            <label>Delivery address<input name="address" placeholder="Flat, street, area" /></label>
            <div className="auth-row">
              <label>City
                <select name="city" defaultValue="Bengaluru">{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
              </label>
              <label>Usual budget (₹)<input name="budget" type="number" min={50} placeholder="No limit" /></label>
            </div>
            <fieldset>
              <legend>Diet</legend>
              {DIETS.map(([v, l]) => (
                <label key={v} className="chip"><input type="radio" name="diet" value={v} defaultChecked={v === "veg"} />{l}</label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Allergies</legend>
              {ALLERGENS.map((a) => (
                <label key={a} className="chip"><input type="checkbox" name="allergens" value={a} />{a === "tree nut" ? "tree nuts" : a}</label>
              ))}
            </fieldset>
        </Fold>
        {error && <p key={errorKey} className="form-error auth-error" role="alert">{error}</p>}
        <button className="primary" disabled={!!busy}>{busy === "form" ? (mode === "login" ? "Logging in…" : "Creating your account…") : mode === "login" ? "Log in" : "Create account"}</button>
      </form>
      <FoodParade />
    </main>
  );
}
