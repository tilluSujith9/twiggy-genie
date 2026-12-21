"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "tree nut", "dairy", "gluten", "egg", "soy", "shellfish", "sesame"];
const DIETS = [
  ["veg", "Vegetarian"],
  ["jain", "Jain"],
  ["eggetarian", "Eggetarian"],
  ["nonveg", "Non-veg"],
] as const;

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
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
    setBusy(false);
    if (res.ok) return router.push("/genie");
    setError((await res.json()).error?.message ?? "Something went wrong. Try again.");
  }

  return (
    <main className="auth">
      <section className="auth-intro">
        <div className="collage" aria-hidden="true">
          <img src="/food/thali-1.jpg" alt="" className="c1" />
          <img src="/food/dosa-2.jpg" alt="" className="c2" />
          <img src="/food/pavbhaji-1.jpg" alt="" className="c3" />
          <img src="/food/sweets-2.jpg" alt="" className="c4" />
        </div>
        <div className="auth-copy">
          <h1>Twiggy Genie</h1>
          <p>Tell Genie what you feel like eating. It knows your diet and allergies, and it never orders without your yes.</p>
        </div>
        <div className="demo" aria-label="Example conversation">
          <p className="demo-user">Something spicy under ₹300, no peanuts</p>
          <p className="demo-genie">Pav Bhaji (Combo) from Urban Co 37: hot, veg, peanut-free, ₹170 + ₹30 delivery. Shall I place it?</p>
          <p className="demo-confirm"><span>Place order ₹200</span></p>
        </div>
      </section>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => setMode("login")}>Log in</button>
          <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => setMode("signup")}>Create account</button>
        </div>
        {mode === "signup" && (
          <label>Name<input name="name" autoComplete="name" /></label>
        )}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required minLength={mode === "signup" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
        {mode === "signup" && (
          <>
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
          </>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "One moment…" : mode === "login" ? "Log in" : "Create account"}</button>
      </form>
    </main>
  );
}
