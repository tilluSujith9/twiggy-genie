// Flat illustrations from the user's own design (Genie AI food ordering), plus five more dishes
// drawn in the same style so every cuisine in the dataset has one. Rendered once as <symbol>s.
import type { ArtId } from "./dishArt";

const steam = (d: string, cls = "") => <path className={`a steam ${cls}`} d={d} />;

export function ArtDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
      <symbol id="ga-biryani" viewBox="0 0 200 200">
        <g fill="none" stroke="var(--st, #fff)" strokeWidth="7" strokeLinecap="round">
          {steam("M70 58q-12-14 0-28t0-24")}{steam("M102 50q-12-14 0-28t0-20", "s2")}{steam("M134 58q-12-14 0-28t0-24", "s3")}
        </g>
        <path d="M42 104q10-34 58-34t58 34z" fill="#FFF3D0" />
        <g fill="#F28C1B">
          <rect x="62" y="84" width="16" height="6" rx="3" transform="rotate(-24 70 87)" /><rect x="92" y="76" width="16" height="6" rx="3" />
          <rect x="120" y="86" width="16" height="6" rx="3" transform="rotate(28 128 89)" /><rect x="78" y="95" width="16" height="6" rx="3" />
        </g>
        <path d="M84 82q8-10 16 0q-8 8-16 0z" fill="#3E8E41" /><circle cx="118" cy="92" r="5" fill="#3E8E41" />
        <path d="M28 104h144q4 74-46 82H74q-50-8-46-82z" fill="#B4501E" /><path d="M36 128h128l-3 16H39z" fill="#FFB61E" /><path d="M24 98h152v14H24z" fill="#7E3210" />
        <path d="M50 160q12 16 30 18" stroke="#D9773F" strokeWidth="6" fill="none" strokeLinecap="round" />
        <g className="a lid">
          <path d="M34 98q8-42 66-42t66 42z" fill="#C9622A" /><rect x="90" y="42" width="20" height="16" rx="7" fill="#7E3210" />
          <path d="M54 84q12-16 32-18" stroke="#E99A64" strokeWidth="6" fill="none" strokeLinecap="round" />
        </g>
      </symbol>

      <symbol id="ga-dosa" viewBox="0 0 200 200">
        <ellipse cx="100" cy="158" rx="92" ry="26" fill="#fff" /><ellipse cx="100" cy="154" rx="78" ry="19" fill="#4D9E47" />
        <g className="a rock">
          <path d="M14 128Q90 66 182 84q10 22-6 38Q96 118 34 158q-22-6-20-30z" fill="#E59A2C" />
          <path d="M30 128Q96 84 170 92" stroke="#F8C468" strokeWidth="7" fill="none" strokeLinecap="round" />
          <g fill="#B96A17"><circle cx="70" cy="122" r="4" /><circle cx="104" cy="108" r="5" /><circle cx="140" cy="104" r="4" /><circle cx="52" cy="138" r="3" /></g>
          <ellipse cx="177" cy="103" rx="9" ry="19" fill="#8F4C10" /><ellipse cx="178" cy="103" rx="5" ry="12" fill="#FFD04A" />
        </g>
        <path d="M92 142h40q0 28-20 28t-20-28z" fill="#C8CDD2" /><ellipse cx="112" cy="142" rx="20" ry="7" fill="#FFFBEA" />
        <path d="M138 138h40q0 28-20 28t-20-28z" fill="#C8CDD2" /><ellipse cx="158" cy="138" rx="20" ry="7" fill="#D9432B" />
        <g fill="none" stroke="var(--st, #fff)" strokeWidth="7" strokeLinecap="round">{steam("M86 66q-10-12 0-24t0-20")}{steam("M124 58q-10-12 0-24t0-20", "s2")}</g>
      </symbol>

      <symbol id="ga-noodles" viewBox="0 0 200 200">
        <ellipse cx="100" cy="112" rx="78" ry="20" fill="#8E1238" /><ellipse cx="100" cy="112" rx="68" ry="15" fill="#F2A93B" />
        <g fill="none" stroke="#FFDD7D" strokeWidth="6" strokeLinecap="round">
          <path d="M44 112q14-12 28 0t28 0 28 0 28 0" />
          <g className="a lift"><path d="M84 116q-8-24 0-44t0-34" /><path d="M96 116q-8-24 0-44t0-34" /><path d="M108 116q-8-24 0-44t0-34" /><path d="M120 116q-8-24 0-44t0-34" /></g>
        </g>
        <g className="a sticks" strokeLinecap="round" strokeWidth="7"><path d="M72 44L188 14" stroke="#5B2411" /><path d="M72 54L190 34" stroke="#7E3A1C" /></g>
        <path d="M52 108q12-12 22 2z" fill="#59B443" /><path d="M134 110q8-14 22-4z" fill="#E23A2E" />
        <path d="M22 112q0 62 56 74h44q56-12 56-74q-22 20-78 20t-78-20z" fill="#D6245F" />
        <path d="M34 142q10 26 38 36" stroke="#F587AB" strokeWidth="6" fill="none" strokeLinecap="round" />
      </symbol>

      <symbol id="ga-chai" viewBox="0 0 200 200">
        <g fill="none" stroke="var(--st, #fff)" strokeWidth="7" strokeLinecap="round">{steam("M72 62q-10-12 0-24t0-24")}{steam("M94 58q-10-12 0-24t0-24", "s2")}</g>
        <ellipse cx="96" cy="180" rx="74" ry="12" fill="#fff" />
        <g className="a dunk">
          <rect x="108" y="22" width="30" height="82" rx="13" fill="#D9963F" transform="rotate(14 123 63)" />
          <g fill="#A86A22"><circle cx="128" cy="44" r="3" /><circle cx="122" cy="62" r="3" /><circle cx="118" cy="80" r="3" /></g>
        </g>
        <path d="M48 84h98l-12 92H60z" fill="#F4E3D2" /><path d="M52 98h90l-10 72H62z" fill="#BF7336" /><path d="M52 98h90l-2 11H54z" fill="#E2A469" />
        <path d="M68 112l4 50M96 112v50M126 112l-4 50" stroke="#D98F55" strokeWidth="5" strokeLinecap="round" />
      </symbol>

      {/* New in the same style */}
      <symbol id="ga-thali" viewBox="0 0 200 200">
        <g fill="none" stroke="var(--st, #fff)" strokeWidth="7" strokeLinecap="round">{steam("M64 70q-10-12 0-24t0-22")}{steam("M134 66q-10-12 0-24t0-22", "s2")}</g>
        <ellipse cx="100" cy="134" rx="92" ry="40" fill="#C8CDD2" /><ellipse cx="100" cy="130" rx="80" ry="33" fill="#E8ECEF" />
        <ellipse cx="60" cy="122" rx="22" ry="11" fill="#A9B0B6" /><ellipse cx="60" cy="119" rx="18" ry="8" fill="#F2B640" />
        <ellipse cx="102" cy="112" rx="22" ry="11" fill="#A9B0B6" /><ellipse cx="102" cy="109" rx="18" ry="8" fill="#D9432B" />
        <ellipse cx="144" cy="122" rx="22" ry="11" fill="#A9B0B6" /><ellipse cx="144" cy="119" rx="18" ry="8" fill="#FFFBEA" />
        <path d="M70 146q30-16 62 0q-30 14-62 0z" fill="#fff" />
        <g className="a hop" style={{ "--h": "-8px" } as React.CSSProperties}>
          <ellipse cx="150" cy="148" rx="26" ry="10" fill="#E9B66B" /><g fill="#B9772F"><circle cx="142" cy="146" r="2.5" /><circle cx="156" cy="150" r="2.5" /></g>
        </g>
        <path d="M54 116q6-6 12 0M96 106q6-6 12 0" stroke="#3E8E41" strokeWidth="4" fill="none" strokeLinecap="round" />
      </symbol>

      <symbol id="ga-fish" viewBox="0 0 200 200">
        <path d="M10 150Q100 96 190 150Q100 196 10 150z" fill="#4D9E47" /><path d="M24 150Q100 112 176 150" stroke="#7CC46F" strokeWidth="5" fill="none" />
        <g className="a rock">
          <path d="M44 120q40-42 96-12l26-20q-4 26 2 46l-28-14q-56 28-96 0z" fill="#E8742B" />
          <path d="M84 104q-6 14 0 28M104 100q-6 16 0 32M124 104q-6 14 0 26" stroke="#B4501E" strokeWidth="6" fill="none" strokeLinecap="round" />
          <circle cx="62" cy="116" r="6" fill="#fff" /><circle cx="61" cy="116" r="3" fill="#1B1F3B" />
        </g>
        <path d="M150 158l26-6-8 22z" fill="#FFD04A" /><path d="M156 160l14-3" stroke="#F2B640" strokeWidth="3" />
        <path d="M30 148q8-8 16 0M40 160q8-8 16 0" stroke="#D9432B" strokeWidth="5" fill="none" strokeLinecap="round" />
      </symbol>

      <symbol id="ga-sweets" viewBox="0 0 200 200">
        <ellipse cx="100" cy="112" rx="78" ry="20" fill="#7A2410" /><ellipse cx="100" cy="112" rx="68" ry="15" fill="#E3A33A" />
        <g className="a hop" style={{ "--h": "-16px" } as React.CSSProperties}><circle cx="72" cy="100" r="22" fill="#8E3A12" /><circle cx="64" cy="92" r="6" fill="#C9692E" /></g>
        <g className="a hop" style={{ "--h": "-22px", animationDelay: ".12s" } as React.CSSProperties}><circle cx="112" cy="94" r="24" fill="#9C4416" /><circle cx="103" cy="85" r="7" fill="#D27A3A" /></g>
        <g className="a hop" style={{ "--h": "-14px", animationDelay: ".24s" } as React.CSSProperties}><circle cx="146" cy="104" r="18" fill="#8E3A12" /><circle cx="140" cy="97" r="5" fill="#C9692E" /></g>
        <path d="M22 112q0 62 56 74h44q56-12 56-74q-22 20-78 20t-78-20z" fill="#3E8BE0" />
        <path d="M34 142q10 26 38 36" stroke="#9CC8EE" strokeWidth="6" fill="none" strokeLinecap="round" />
        <g fill="#3E8E41"><circle cx="92" cy="74" r="3" /><circle cx="128" cy="70" r="3" /></g>
      </symbol>

      <symbol id="ga-salad" viewBox="0 0 200 200">
        <g className="a rock">
          <path d="M40 104q4-36 30-30q6-26 30-16q20-18 38 6q30-4 26 40z" fill="#59B443" />
          <path d="M60 92q10-18 26-10M104 70q14-6 22 10" stroke="#8ED36F" strokeWidth="6" fill="none" strokeLinecap="round" />
          <circle cx="86" cy="96" r="11" fill="#E23A2E" /><circle cx="86" cy="96" r="5" fill="#F57A6B" />
          <circle cx="126" cy="94" r="10" fill="#E23A2E" /><circle cx="126" cy="94" r="4" fill="#F57A6B" />
          <rect x="100" y="82" width="8" height="24" rx="4" fill="#F28C1B" transform="rotate(30 104 94)" />
          <g fill="#FFF3D0"><circle cx="62" cy="100" r="5" /><circle cx="146" cy="98" r="5" /></g>
        </g>
        <path d="M22 104h156q-4 70-56 80H78q-52-10-56-80z" fill="#2FA37A" /><path d="M18 98h164v12H18z" fill="#1F7A5A" />
        <path d="M40 134q10 28 40 38" stroke="#7FD3B0" strokeWidth="6" fill="none" strokeLinecap="round" />
      </symbol>

      <symbol id="ga-pavbhaji" viewBox="0 0 200 200">
        <g fill="none" stroke="var(--st, #fff)" strokeWidth="7" strokeLinecap="round">{steam("M70 66q-10-12 0-24t0-22")}{steam("M100 60q-10-12 0-24t0-22", "s2")}</g>
        <ellipse cx="100" cy="146" rx="92" ry="32" fill="#fff" /><ellipse cx="100" cy="142" rx="80" ry="25" fill="#F0F2F4" />
        <path d="M38 138q4-34 46-36q42 2 46 36q-46 12-92 0z" fill="#D9532B" />
        <path d="M50 124q14-12 30-10" stroke="#F08A5D" strokeWidth="6" fill="none" strokeLinecap="round" />
        <rect x="70" y="100" width="22" height="16" rx="4" fill="#FFE28A" className="a hop" style={{ "--h": "-6px" } as React.CSSProperties} />
        <g fill="#FFF3D0"><circle cx="60" cy="120" r="4" /><circle cx="110" cy="116" r="4" /></g><g fill="#59B443"><circle cx="96" cy="124" r="3" /><circle cx="76" cy="128" r="3" /></g>
        <g className="a rock">
          <path d="M126 140q0-30 24-30t24 30z" fill="#E9A24A" /><path d="M150 140q0-30 22-30t22 30z" fill="#D98A35" transform="translate(-6 4)" />
          <path d="M134 124q8-8 16-6" stroke="#F6C77D" strokeWidth="5" fill="none" strokeLinecap="round" />
        </g>
      </symbol>

      <symbol id="ga-mini" viewBox="0 0 200 250">
        <path d="M72 196Q100 184 128 196C132 216 118 224 124 234Q104 254 60 244Q84 240 82 226Q70 214 72 196Z" fill="#3E8BE0" />
        <path d="M78 200Q46 196 48 168Q50 150 62 134M122 200Q154 196 152 168Q150 150 138 134" fill="none" stroke="#3E8BE0" strokeWidth="13" strokeLinecap="round" />
        <path d="M76 194l18-4-3 26q-12-6-15-22zM124 194l-18-4 3 26q12-6 15-22z" fill="#1B1F3B" />
        <circle cx="100" cy="170" r="25" fill="#7DBDF2" /><circle cx="91" cy="169" r="4" fill="#1B1F3B" /><circle cx="109" cy="169" r="4" fill="#1B1F3B" />
        <path d="M100 179q-8-4-16 1M100 179q8-4 16 1" stroke="#1B1F3B" strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M92 185q8 7 16 0z" fill="#fff" />
        <path d="M74 162Q70 136 100 136Q130 136 126 162Q100 146 74 162Z" fill="#1B1F3B" /><circle cx="100" cy="147" r="5" fill="#FFD25E" />
        <ellipse cx="100" cy="130" rx="62" ry="8" fill="#1B1F3B" /><ellipse cx="100" cy="126" rx="62" ry="7" fill="#FFF7E4" />
      </symbol>
    </svg>
  );
}

/** A dish illustration on its coloured tile. */
export function DishArt({ id, size, tile }: { id: ArtId; size: number; tile?: string }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} aria-hidden="true" className="dish-ill" style={tile ? { background: tile } : undefined}>
      <use href={`#ga-${id}`} />
    </svg>
  );
}

export type Mood = "think" | "cheer" | "whirl" | null;

/** The big genie rising from the lamp, holding up the dish on a platter. */
export function GenieStage({ dish, mood, pop }: { dish: ArtId; mood: Mood; pop: number }) {
  return (
    <svg viewBox="0 0 380 620" role="img" aria-label="Genie rising from a lamp, holding up a dish on a platter" className="stage-art">
      <path d="M96 556Q46 560 18 512q34 14 84 8zM284 548q66-28 64 14t-76 22" fill="none" stroke="#E0A84A" strokeWidth="14" strokeLinejoin="round" />
      <path d="M96 556Q46 560 18 512q34 14 84 8z" fill="#E0A84A" />
      <g className={`genie-body ${mood ? `mood-${mood}` : ""}`}>
        <g className="a bob">
          <path d="M126 378Q190 352 254 378C266 440 230 456 252 484C270 512 226 540 190 540C214 506 178 494 156 470C132 444 116 420 126 378Z" fill="#3E8BE0" />
          <path d="M140 386Q92 388 74 336Q66 290 98 238M240 386Q288 388 306 336Q314 290 282 238" fill="none" stroke="#3E8BE0" strokeWidth="30" strokeLinecap="round" />
          <path d="M66 322l30-8M314 322l-30-8" stroke="#FFF7E4" strokeWidth="12" strokeLinecap="round" />
          <path d="M130 372Q160 362 176 366L170 440Q138 428 126 396ZM250 372Q220 362 204 366L210 440Q238 428 254 396Z" fill="#1B1F3B" />
          <path d="M150 456Q190 474 236 452" stroke="#FFF7E4" strokeWidth="13" fill="none" strokeLinecap="round" />
          <ellipse cx="190" cy="316" rx="52" ry="50" fill="#7DBDF2" /><circle cx="136" cy="322" r="10" fill="#7DBDF2" /><circle cx="244" cy="322" r="10" fill="#7DBDF2" />
          <g className="a blink">
            <ellipse cx="170" cy="312" rx="10" ry="12" fill="#fff" /><ellipse cx="210" cy="312" rx="10" ry="12" fill="#fff" />
            <circle cx="171" cy="309" r="6" fill="#1B1F3B" /><circle cx="211" cy="309" r="6" fill="#1B1F3B" />
          </g>
          <path d="M190 332q-14-6-26 2t-18-4M190 332q14-6 26 2t18-4" stroke="#1B1F3B" strokeWidth="6" fill="none" strokeLinecap="round" /><path d="M174 343q16 15 32 0z" fill="#fff" />
          <path d="M136 300Q128 244 190 242Q252 244 244 300Q190 268 136 300Z" fill="#1B1F3B" />
          <path d="M146 276Q186 246 236 268" stroke="#3A4180" strokeWidth="6" fill="none" strokeLinecap="round" /><circle cx="190" cy="270" r="9" fill="#FFD25E" />
          <ellipse cx="190" cy="226" rx="132" ry="15" fill="#1B1F3B" /><ellipse cx="190" cy="220" rx="132" ry="13" fill="#FFF7E4" />
          <g key={pop} className={`platter ${pop ? (pop % 2 ? "pop-a" : "pop-b") : ""}`}>
            <use href={`#ga-${dish}`} x="92" y="28" width="196" height="196" />
          </g>
        </g>
      </g>
      {mood && mood !== "think" && (
        <g aria-hidden="true" key={`s${pop}${mood}`}>
          <path transform="translate(52 150)" className="a spark" d="M0-16L5-5 16 0 5 5 0 16-5 5-16 0-5-5z" fill="#FFD25E" />
          <path transform="translate(330 130)" className="a spark" style={{ animationDelay: ".08s" }} d="M0-14L4-4 14 0 4 4 0 14-4 4-14 0-4-4z" fill="#1D5FA8" />
          <path transform="translate(40 270)" className="a spark" style={{ animationDelay: ".16s" }} d="M0-10L3-3 10 0 3 3 0 10-3 3-10 0-3-3z" fill="#1D5FA8" />
          <path transform="translate(342 262)" className="a spark" style={{ animationDelay: ".12s" }} d="M0-12L4-4 12 0 4 4 0 12-4 4-12 0-4-4z" fill="#FFD25E" />
        </g>
      )}
      <path d="M88 532h204q8 76-60 82h-84q-68-6-60-82z" fill="#E0A84A" /><rect x="78" y="520" width="224" height="20" rx="10" fill="#3E8BE0" />
      <path d="M112 562q8 26 34 34" stroke="#F6D48A" strokeWidth="8" fill="none" strokeLinecap="round" />
    </svg>
  );
}
