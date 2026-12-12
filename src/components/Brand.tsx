export function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="brand" aria-label="The Turn">
    <svg className="brand-mark" viewBox="0 0 54 54" aria-hidden="true">
      <path d="M18 40V9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M19 10c10 1 13 7 22 4-3 8-11 9-22 5z" fill="currentColor" />
      <circle cx="34" cy="40" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
      <g fill="currentColor">
        <circle cx="33.2" cy="37" r=".55" />
        <circle cx="36" cy="38.3" r=".65" />
        <circle cx="31" cy="39.8" r=".6" />
        <circle cx="34" cy="40.4" r=".7" />
        <circle cx="36.6" cy="41.7" r=".55" />
        <circle cx="32.7" cy="43" r=".55" />
      </g>
    </svg>
    {!compact && <div><strong>THE TURN</strong><small>Good Golf. Great Company.</small></div>}
  </div>
}
