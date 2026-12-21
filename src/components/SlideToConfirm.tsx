"use client";
import { useRef, useState } from "react";

/** Slide the thumb to the end to place the order. Enter or Space on the thumb does the same, for
 * keyboards and screen readers. A plain tap only nudges, so a stray touch never orders. */
export function SlideToConfirm({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [x, setX] = useState(0);
  const [done, setDone] = useState(false);
  const max = () => (track.current ? track.current.clientWidth - 52 : 200);

  function finish() {
    setDone(true);
    setX(max());
    onConfirm();
  }
  return (
    <div ref={track} className={`slide ${done ? "is-done" : ""}`} style={{ "--x": `${x}px` } as React.CSSProperties}>
      <span className="slide-fill" aria-hidden="true" />
      <span className="slide-label" aria-hidden="true">{done ? "Placing your order…" : `Slide to ${label.charAt(0).toLowerCase()}${label.slice(1)}`}</span>
      <button
        type="button"
        className="slide-thumb"
        aria-label={`${label}. Slide right, or press Enter.`}
        disabled={done}
        onPointerDown={(e) => {
          start.current = e.clientX - x;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (start.current === null) return;
          setX(Math.max(0, Math.min(max(), e.clientX - start.current)));
        }}
        onPointerUp={() => {
          start.current = null;
          if (x > max() * 0.85) finish();
          else setX(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            finish();
          }
        }}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
