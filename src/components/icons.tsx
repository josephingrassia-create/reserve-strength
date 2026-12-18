export function Barbell({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="4" y="17" width="7" height="14" rx="1.5" fill="currentColor" />
      <rect x="12" y="20" width="4" height="8" fill="currentColor" />
      <rect x="16" y="22" width="16" height="4" fill="currentColor" />
      <rect x="32" y="20" width="4" height="8" fill="currentColor" />
      <rect x="37" y="17" width="7" height="14" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function IconToday() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v5l3 2" />
    </svg>
  );
}

export function IconWeek() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </svg>
  );
}

export function IconGym() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 9v6M8 7v10M16 7v10M20 9v6M8 12h8" />
    </svg>
  );
}

export function IconHistory() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M5 13a7 7 0 1 0 2-5" />
      <path d="M5 5v4h4M12 9v4l2 2" />
    </svg>
  );
}
