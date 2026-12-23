"use client";
import { useEffect, useRef, useState } from "react";

export type Prefs = { diet: string; allergens: string[]; budget: number | null };

export const DIET_LABEL: Record<string, string> = { veg: "Vegetarian", jain: "Jain", eggetarian: "Eggetarian", nonveg: "Non-veg" };
const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
const ALLERGENS = ["peanut", "tree nut", "dairy", "gluten", "egg", "soy", "shellfish", "sesame"];
const allergenLabel = (a: string) => (a === "tree nut" ? "tree nuts" : a);

/** Closes a popover on Escape or a click outside it. */
export function useDismiss(ref: React.RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, close, ref]);
}

/**
 * The diet and allergy tags at the top of the chat, and the editor they open. Saving shows the
 * new tags at once; the page reverts them if the server refuses.
 */
export function Preferences({ prefs, onSave }: { prefs: Prefs; onSave: (next: Prefs) => Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Prefs>(prefs);
  const [budgetText, setBudgetText] = useState(prefs.budget === null ? "" : String(prefs.budget));
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(box, open, () => setOpen(false));

  function start() {
    setDraft(prefs);
    setBudgetText(prefs.budget === null ? "" : String(prefs.budget));
    setProblem(null);
    setOpen(!open);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const budget = budgetText.trim() === "" ? null : Math.round(Number(budgetText));
    if (budget !== null && (!Number.isFinite(budget) || budget < 50)) return setProblem("Set a budget of ₹50 or more, or leave it empty for no limit.");
    setOpen(false);
    const err = await onSave({ ...draft, budget });
    if (err) {
      setProblem(err);
      setOpen(true);
    }
  }

  const toggle = (a: string) => setDraft((d) => ({ ...d, allergens: d.allergens.includes(a) ? d.allergens.filter((x) => x !== a) : [...d.allergens, a] }));
  const options = [...ALLERGENS, ...draft.allergens.filter((a) => !ALLERGENS.includes(a))];

  return (
    <div className="prefs" ref={box}>
      <button type="button" className="prefs-btn" aria-expanded={open} aria-haspopup="dialog" onClick={start} aria-label="Your food preferences. Tap to change">
        <span className="pref pref-diet">{DIET_LABEL[prefs.diet] ?? prefs.diet}</span>
        {prefs.allergens.map((a) => <span key={a} className="pref pref-no">no {allergenLabel(a)}</span>)}
        {prefs.budget !== null && <span className="pref">under ₹{prefs.budget}</span>}
        <span className="pref pref-edit">
          <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M11.5 2.5l2 2L6 12H4v-2z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
          Edit
        </span>
      </button>
      {open && (
        <form className="prefs-pop" role="dialog" aria-label="Your food preferences" onSubmit={save}>
          <p className="prefs-title">Your food preferences</p>
          <fieldset>
            <legend>Diet</legend>
            <div className="prefs-chips">
              {DIETS.map((d) => (
                <button key={d} type="button" className="prefs-chip" aria-pressed={draft.diet === d} onClick={() => setDraft((x) => ({ ...x, diet: d }))}>{DIET_LABEL[d]}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Allergies</legend>
            <div className="prefs-chips">
              {options.map((a) => (
                <button key={a} type="button" className="prefs-chip prefs-allergy" aria-pressed={draft.allergens.includes(a)} onClick={() => toggle(a)}>{allergenLabel(a)}</button>
              ))}
            </div>
          </fieldset>
          <label className="prefs-budget">
            Usual budget, delivery included
            <span><span aria-hidden="true">₹</span><input inputMode="numeric" value={budgetText} onChange={(e) => setBudgetText(e.target.value.replace(/[^\d]/g, ""))} placeholder="No limit" /></span>
          </label>
          {problem && <p className="prefs-problem" role="alert">{problem}</p>}
          <p className="prefs-note">Genie uses these from your next message, and won&apos;t add dishes that don&apos;t fit.</p>
          <div className="prefs-actions">
            <button type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="prefs-save">Save</button>
          </div>
        </form>
      )}
    </div>
  );
}
