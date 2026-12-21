"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Profile = { name: string | null; address: string | null; city: string; diet: string; allergens: string[]; budget: number | null };
const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "tree nut", "dairy", "gluten", "egg", "soy", "shellfish", "sesame"];
const DIETS = [["veg", "Vegetarian"], ["jain", "Jain"], ["eggetarian", "Eggetarian"], ["nonveg", "Non-veg"]] as const;

export function AccountForm({ user }: { user: Profile }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "saved" | string>("idle");

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("saving");
    const f = new FormData(e.currentTarget);
    const res = await fetch("/api/profile", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: f.get("name") || undefined, address: f.get("address") || undefined, city: f.get("city"), diet: f.get("diet"), allergens: f.getAll("allergens"), budget: f.get("budget") ? Number(f.get("budget")) : undefined }),
    });
    setState(res.ok ? "saved" : ((await res.json()).error?.message ?? "Couldn't save. Check the fields and try again."));
    router.refresh();
  }

  async function logOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const city = CITIES.find((c) => c.toLowerCase() === user.city) ?? "Bengaluru";
  return (
    <form className="auth-form" onSubmit={save}>
      <label>Name<input name="name" defaultValue={user.name ?? ""} /></label>
      <label>Delivery address<input name="address" defaultValue={user.address ?? ""} /></label>
      <div className="auth-row">
        <label>City<select name="city" defaultValue={city}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Usual budget (₹)<input name="budget" type="number" min={50} defaultValue={user.budget ?? ""} placeholder="No limit" /></label>
      </div>
      <fieldset>
        <legend>Diet</legend>
        {DIETS.map(([v, l]) => <label key={v} className="chip"><input type="radio" name="diet" value={v} defaultChecked={user.diet === v} />{l}</label>)}
      </fieldset>
      <fieldset>
        <legend>Allergies</legend>
        {ALLERGENS.map((a) => <label key={a} className="chip"><input type="checkbox" name="allergens" value={a} defaultChecked={user.allergens.includes(a)} />{a === "tree nut" ? "tree nuts" : a}</label>)}
      </fieldset>
      {state === "saved" && <p className="form-ok" role="status">Saved. Genie uses this from your next message.</p>}
      {state !== "idle" && state !== "saving" && state !== "saved" && <p className="form-error" role="alert">{state}</p>}
      <div className="confirm-actions">
        <button className="primary" disabled={state === "saving"}>{state === "saving" ? "Saving…" : "Save changes"}</button>
        <button type="button" className="ghost" onClick={logOut}>Log out</button>
      </div>
    </form>
  );
}
