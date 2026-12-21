"use client";
import { useEffect, useRef, useState } from "react";

type Recognition = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: any) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

/** Mic button: browser speech recognition (Indian English, works for Hinglish too). Hidden where unsupported. */
export function MicButton({ onText, disabled }: { onText: (t: string) => void; disabled: boolean }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);

  useEffect(() => {
    const Ctor = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    const r: Recognition = new Ctor();
    r.lang = "en-IN";
    r.interimResults = false;
    r.onresult = (e) => onText(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setSupported(true);
  }, [onText]);

  if (!supported) return null;
  return (
    <button
      type="button"
      className={`mic ${listening ? "is-listening" : ""}`}
      aria-pressed={listening}
      aria-label={listening ? "Stop listening" : "Speak your order"}
      disabled={disabled}
      onClick={() => {
        if (listening) return rec.current?.stop();
        setListening(true);
        rec.current?.start();
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" /></svg>
    </button>
  );
}

export function speak(text: string): void {
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text.replace(/[*`]/g, ""));
  u.lang = "en-IN";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}
