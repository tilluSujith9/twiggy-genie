"use client";

import { useState } from "react";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const title = (c: string) => CITIES.find((x) => x.toLowerCase() === c.toLowerCase()) ?? c;

/** "Delivering to …" in the header: change city and address without leaving the chat. */
export function LocationPicker({ city, address, billFrom }: { city: string; address: string | null; billFrom: string | null }) {
  const [open, setOpen] = useState(false);
  const [newCity, setNewCity] = useState(title(city));
  const [newAddress, setNewAddress] = useState(address ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const moving = newCity.toLowerCase() !== city.toLowerCase();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/profile/location", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ city: newCity, address: newAddress }) });
    if (!res.ok) {
      setSaving(false);
      return setProblem((await res.json()).error?.message ?? "Couldn't change the location. Try again.");
    }
    // Restaurants, the bill and Genie all depend on the city: start fresh from the server.
    location.reload();
  }

  return (
    <div className="loc">
      <button type="button" className="loc-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="loc-label">Delivering to </span><strong>{address || title(city)}</strong>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      {open && (
        <form className="loc-pop" onSubmit={save}>
          <label>
            City
            <select value={newCity} onChange={(e) => setNewCity(e.target.value)}>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>
            Address
            <input value={newAddress} onChange={(e) => setNewAddress(e.target.value)} placeholder="House, street, area" maxLength={300} autoComplete="street-address" />
          </label>
          {moving && billFrom && <p className="loc-warn">Your bill from {billFrom} will be cleared, since it doesn&apos;t deliver to {newCity}.</p>}
          {problem && <p className="loc-warn" role="alert">{problem}</p>}
          <div className="loc-actions">
            <button type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="loc-save" disabled={saving}>{saving ? "Saving…" : "Deliver here"}</button>
          </div>
        </form>
      )}
    </div>
  );
}
