/** Voice waveform turning into a check mark, inside a stamp ring: "your voice becomes proof". */
export function LogoMark({ size = 44, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill="#ffcb05" stroke="#1d2125" strokeWidth="4" />
      <circle cx="32" cy="32" r="23" fill="none" stroke="#1d2125" strokeWidth="1.5" strokeDasharray="2 3" />
      <g stroke="#1d2125" strokeWidth="4.5" strokeLinecap="round" fill="none">
        <path d="M16 29v6M22.5 24v16M29 27v10" />
        <path d="M35 32.5l5.5 6L49 24" />
      </g>
    </svg>
  );
}

export function Logo({ tagline }: { tagline?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="leading-none">
        <span className="block font-display text-[34px] leading-[0.9]">गवाह</span>
        {tagline && <span className="block text-xs font-semibold text-ink-soft">{tagline}</span>}
      </div>
    </div>
  );
}
