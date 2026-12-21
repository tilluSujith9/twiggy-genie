/** Genie's mark: a brass lamp whose steam moves while Genie is working. */
export function GenieMark({ size = 34, busy = false }: { size?: number; busy?: boolean }) {
  return (
    <svg className={`genie-mark ${busy ? "is-busy" : ""}`} viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <circle cx="20" cy="20" r="20" fill="#123b26" />
      <g className="genie-steam" fill="none" stroke="#e3a21a" strokeWidth="1.8" strokeLinecap="round">
        <path d="M17 15c-2-2 1-4-1-6" />
        <path d="M21 14c-2-2 1-4-1-6" />
      </g>
      <path d="M9 24c3 0 4-3 8-3h9c2 0 3-2 5-2-1 3-2 6-6 7H14c-3 0-4-1-5-2z" fill="#e3a21a" />
      <path d="M26 21c2-1 4 0 5-2" stroke="#e3a21a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <rect x="16" y="26" width="9" height="3" rx="1.2" fill="#c98a14" />
      <ellipse cx="20.5" cy="20.4" rx="3.4" ry="1.4" fill="#f4c55a" />
    </svg>
  );
}
