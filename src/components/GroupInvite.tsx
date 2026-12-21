"use client";

import { useState } from "react";

/** The host's "Invite friends" control: makes a shareable link that adds to this bill. */
export function GroupInvite({ onStart }: { onStart: () => void }) {
  const [link, setLink] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  async function start() {
    const res = await fetch("/api/group", { method: "POST" });
    if (!res.ok) return setSaid("Couldn't make a link. Try again.");
    const { code } = await res.json();
    const url = `${location.origin}/group/${code}`;
    setLink(url);
    onStart();
    if (navigator.share) {
      navigator.share({ title: "Add to my Twiggy order", url }).catch(() => {});
    } else {
      await navigator.clipboard?.writeText(url).catch(() => {});
      setSaid("Link copied. Friends can add dishes for the next 3 hours.");
    }
  }

  async function copy() {
    await navigator.clipboard?.writeText(link!).catch(() => {});
    setSaid("Link copied.");
  }

  if (!link)
    return (
      <button type="button" className="bill-invite" onClick={start}>
        Invite friends to add dishes
      </button>
    );
  return (
    <div className="bill-share">
      <p>Friends can add to this bill for 3 hours. Their dishes still follow your diet and allergies, and only you can place the order.</p>
      <div className="bill-share-row">
        <input readOnly value={link} aria-label="Group order link" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={copy}>
          Copy
        </button>
      </div>
      {said && <p role="status">{said}</p>}
    </div>
  );
}
