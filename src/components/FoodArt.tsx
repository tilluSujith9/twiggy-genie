// Hand-drawn SVG plates, one per cuisine in the dataset, all seen from above on a steel plate.
// Drawn here instead of photos: no licences, no network, and they load instantly.

const STEEL = "#cfd6d3";
const STEEL_IN = "#e6ebe9";

function Plate({ children, rim = true }: { children: React.ReactNode; rim?: boolean }) {
  return (
    <>
      {rim && <circle cx="60" cy="60" r="57" fill={STEEL} />}
      {rim && <circle cx="60" cy="60" r="49" fill={STEEL_IN} />}
      {rim && <path d="M26 34a42 42 0 0 1 30-19" stroke="#fff" strokeOpacity=".7" strokeWidth="3" fill="none" strokeLinecap="round" />}
      {children}
    </>
  );
}

const Katori = ({ x, y, r = 13, fill, children }: { x: number; y: number; r?: number; fill: string; children?: React.ReactNode }) => (
  <g>
    <circle cx={x} cy={y} r={r + 2.5} fill="#b9c2be" />
    <circle cx={x} cy={y} r={r} fill={fill} />
    {children}
  </g>
);

const ART: Record<string, React.ReactNode> = {
  "South Indian": (
    <Plate>
      <g transform="rotate(-28 60 60)">
        <rect x="24" y="49" width="68" height="22" rx="11" fill="#d99a3d" />
        <rect x="24" y="49" width="68" height="9" rx="4.5" fill="#e8b45c" />
        <path d="M34 63h10M50 65h12M68 62h9" stroke="#b97a28" strokeWidth="1.6" strokeLinecap="round" />
      </g>
      <Katori x={34} y={86} r={11} fill="#f4efe2">
        <circle cx="31" cy="84" r="1.6" fill="#5f8f38" /><circle cx="37" cy="88" r="1.4" fill="#5f8f38" /><circle cx="35" cy="82" r="1.2" fill="#c2361f" />
      </Katori>
      <Katori x={86} y={34} r={11} fill="#c9672a">
        <circle cx="83" cy="32" r="2" fill="#e8a15a" /><circle cx="89" cy="36" r="1.6" fill="#7aa83f" />
      </Katori>
    </Plate>
  ),
  Biryani: (
    <Plate rim={false}>
      <circle cx="60" cy="60" r="56" fill="#6b4a2b" />
      <circle cx="60" cy="60" r="50" fill="#8a6038" />
      <circle cx="60" cy="60" r="44" fill="#f4ecd8" />
      <path d="M30 52c8-6 14 2 22-3s12-8 20-2M40 78c6-4 12 1 18-2s10-6 16-1" stroke="#e3a21a" strokeWidth="7" strokeLinecap="round" fill="none" opacity=".85" />
      <path d="M48 40c5 2 8 0 12-2M68 70c4 2 7 1 10-1M36 64c3 1 6 0 8-2" stroke="#8a4a1e" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <ellipse cx="74" cy="48" rx="5" ry="2.6" fill="#4f8a35" transform="rotate(30 74 48)" />
      <ellipse cx="46" cy="72" rx="5" ry="2.6" fill="#4f8a35" transform="rotate(-20 46 72)" />
      <circle cx="58" cy="60" r="8" fill="#fbf6ea" /><circle cx="58" cy="60" r="4.2" fill="#f0b429" />
    </Plate>
  ),
  Chinese: (
    <Plate rim={false}>
      <circle cx="60" cy="62" r="48" fill="#fdfcf7" />
      <circle cx="60" cy="62" r="48" fill="none" stroke="#c2361f" strokeWidth="4" />
      <circle cx="60" cy="62" r="40" fill="#f0d79a" />
      <path d="M28 56c6-6 10 6 16 0s10 6 16 0 10 6 16 0 8 4 12 0M26 66c6-6 10 6 16 0s10 6 16 0 10 6 16 0 10 4 14 0M30 76c6-6 10 6 16 0s10 6 16 0 10 6 16 0" stroke="#d9a94a" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="46" cy="50" r="2.4" fill="#5f9e3a" /><circle cx="70" cy="74" r="2.4" fill="#5f9e3a" /><circle cx="76" cy="54" r="2" fill="#c2361f" /><circle cx="42" cy="74" r="2" fill="#d9672a" />
      <rect x="62" y="6" width="5" height="70" rx="2.5" fill="#3b2a1e" transform="rotate(38 64 40)" />
      <rect x="72" y="8" width="5" height="70" rx="2.5" fill="#523a29" transform="rotate(44 74 42)" />
    </Plate>
  ),
  "Street Food": (
    <Plate>
      {[
        [42, 42], [70, 38], [36, 68], [62, 64], [84, 62],
      ].map(([x, y]) => (
        <g key={`${x}${y}`}>
          <circle cx={x} cy={y} r="12" fill="#d9a55a" />
          <circle cx={x - 3} cy={y - 3} r="5" fill="#a8702e" />
          <circle cx={x + 3} cy={y + 4} r="2.5" fill="#e8c17e" />
        </g>
      ))}
      <Katori x={70} y={88} r={10} fill="#7aa83f"><circle cx="67" cy="86" r="2" fill="#a9cf6a" /></Katori>
    </Plate>
  ),
  Healthy: (
    <Plate rim={false}>
      <circle cx="60" cy="60" r="52" fill="#fdfcf7" />
      <circle cx="60" cy="60" r="52" fill="none" stroke="#cfd6d3" strokeWidth="3" />
      <ellipse cx="44" cy="46" rx="16" ry="9" fill="#6fa04a" transform="rotate(-30 44 46)" />
      <ellipse cx="72" cy="42" rx="15" ry="8" fill="#4f8a35" transform="rotate(25 72 42)" />
      <ellipse cx="40" cy="74" rx="14" ry="8" fill="#86b85a" transform="rotate(20 40 74)" />
      <circle cx="76" cy="72" r="10" fill="#d9483b" /><path d="M71 72h10" stroke="#f08a7e" strokeWidth="2" />
      <circle cx="58" cy="62" r="9" fill="#cfe3a8" /><circle cx="58" cy="62" r="9" fill="none" stroke="#5f8f38" strokeWidth="2.4" />
      <circle cx="60" cy="86" r="3.4" fill="#e2c38a" /><circle cx="66" cy="88" r="3.4" fill="#e2c38a" /><circle cx="54" cy="88" r="3.2" fill="#e2c38a" />
    </Plate>
  ),
  Desserts: (
    <Plate rim={false}>
      <circle cx="60" cy="60" r="50" fill="#fdfcf7" />
      <circle cx="60" cy="60" r="50" fill="none" stroke="#cfd6d3" strokeWidth="3" />
      <circle cx="60" cy="60" r="40" fill="#e9b45a" />
      {[
        [48, 50], [72, 52], [58, 74],
      ].map(([x, y]) => (
        <g key={`${x}${y}`}>
          <circle cx={x} cy={y} r="13" fill="#7a3418" />
          <ellipse cx={x - 4} cy={y - 5} rx="4" ry="2.4" fill="#fff" opacity=".55" />
        </g>
      ))}
      <path d="M44 66l4-2M76 66l3 2M62 44l3-2" stroke="#7aa83f" strokeWidth="2.4" strokeLinecap="round" />
    </Plate>
  ),
  "North Indian": (
    <Plate>
      <Katori x={40} y={36} r={13} fill="#e3a21a"><circle cx="37" cy="34" r="2" fill="#f4d27a" /></Katori>
      <Katori x={78} y={34} r={13} fill="#d9672a">
        <rect x="72" y="30" width="5" height="5" rx="1" fill="#fbf3e2" /><rect x="80" y="35" width="5" height="5" rx="1" fill="#fbf3e2" />
      </Katori>
      <Katori x={88} y={68} r={11} fill="#f7f4ea"><circle cx="86" cy="66" r="1.6" fill="#7aa83f" /></Katori>
      <ellipse cx="48" cy="76" rx="24" ry="17" fill="#e8c992" transform="rotate(-15 48 76)" />
      <circle cx="40" cy="72" r="2.6" fill="#b5803e" /><circle cx="52" cy="80" r="2.2" fill="#b5803e" /><circle cx="56" cy="70" r="1.8" fill="#b5803e" />
      <circle cx="64" cy="54" r="9" fill="#f4ecd8" />
    </Plate>
  ),
  Seafood: (
    <Plate>
      <g transform="rotate(-18 60 60)">
        <ellipse cx="54" cy="60" rx="27" ry="14" fill="#c77d32" />
        <path d="M79 60l13-10v20z" fill="#b06a26" />
        <circle cx="35" cy="56" r="2.6" fill="#2a1d12" />
        <path d="M46 51c3 5 3 13 0 18M55 50c3 6 3 14 0 20M64 51c3 5 3 13 0 18" stroke="#9a5a1e" strokeWidth="2" fill="none" />
      </g>
      <path d="M78 86a12 12 0 0 1 16-12z" fill="#f2d34b" />
      <path d="M78 86a12 12 0 0 1 16-12" stroke="#e0b52a" strokeWidth="2" fill="none" />
      <ellipse cx="34" cy="84" rx="8" ry="4" fill="#4f8a35" transform="rotate(-30 34 84)" />
      <circle cx="44" cy="90" r="4" fill="#d9483b" />
    </Plate>
  ),
};

/** A cuisine's plate. Unknown cuisines get the thali. */
export function FoodArt({ cuisine, size = 64, className }: { cuisine?: string; size?: number; className?: string }) {
  const art = (cuisine && ART[cuisine]) || ART["North Indian"];
  return (
    <svg className={className} viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" focusable="false">
      {art}
    </svg>
  );
}

/** Guess a dish's cuisine from its name, for dish cards that don't carry one. */
export function cuisineOfDish(name: string): string {
  const n = name.toLowerCase();
  if (/biryani|pulao/.test(n)) return "Biryani";
  if (/dosa|idli|vada|uttapam|upma|pongal|sambar/.test(n)) return "South Indian";
  if (/noodle|chow|manchurian|fried rice|momo|hakka|szechuan|schezwan|spring roll/.test(n)) return "Chinese";
  if (/puri|chaat|pav|bhel|samosa|kachori|tikki|roll|frankie|bajji|bhaji/.test(n)) return "Street Food";
  if (/salad|bowl|quinoa|oats|smoothie|sprout|grilled/.test(n)) return "Healthy";
  if (/jamun|halwa|kheer|barfi|ladoo|rasgulla|kulfi|cake|brownie|ice cream|payasam|jalebi|rabri|sweet/.test(n)) return "Desserts";
  if (/fish|prawn|crab|squid|lobster|seafood|meen|surmai|pomfret/.test(n)) return "Seafood";
  return "North Indian";
}
