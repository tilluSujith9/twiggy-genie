"use client";
import { useEffect, useRef, useState } from "react";
import { withSpeech } from "./speech";

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: any) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

/** Mic button: browser speech recognition (Indian English, works for Hinglish too). What you say is
 * written into the message box as you speak; nothing is sent. Press ✕ to stop, then edit or Send.
 * Hidden where the browser has no speech recognition. */
export function MicButton({ typed, onText, onStop, disabled }: { typed: string; onText: (t: string) => void; onStop: () => void; disabled: boolean }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const base = useRef("");
  const active = useRef(false); // false once stop was asked for: late results are ignored
  // Latest callbacks in refs, so the recogniser is created once and not reset mid-sentence.
  const cb = useRef({ onText, onStop });
  cb.current = { onText, onStop };

  useEffect(() => {
    const Ctor = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    const r: Recognition = new Ctor();
    r.lang = "en-IN";
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e) => active.current && cb.current.onText(withSpeech(base.current, Array.from(e.results as ArrayLike<any>, (x) => x[0].transcript)));
    r.onend = () => {
      active.current = false;
      setListening(false);
      cb.current.onStop();
    };
    r.onerror = () => {
      active.current = false;
      setListening(false);
    };
    rec.current = r;
    setSupported(true);
    return () => r.stop();
  }, []);

  // Sending (the chat turns busy) stops the mic, so nothing heard afterwards refills the box.
  useEffect(() => {
    if (disabled && active.current) {
      active.current = false;
      rec.current?.stop();
    }
  }, [disabled]);

  if (!supported) return null;
  return (
    <button
      type="button"
      className={`mic ${listening ? "is-listening" : ""}`}
      aria-pressed={listening}
      aria-label={listening ? "Stop listening" : "Speak your order"}
      title={listening ? "Stop listening" : "Speak your order"}
      disabled={disabled}
      onClick={() => {
        // ✕: stop listening but keep the browser's final words, which arrive just after stopping.
        if (listening) return rec.current?.stop();
        base.current = typed;
        active.current = true;
        setListening(true);
        cb.current.onText(typed);
        rec.current?.start();
      }}
    >
      {listening ? (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" /></svg>
      )}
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
