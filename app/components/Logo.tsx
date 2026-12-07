/**
 * Brier mark: a probability dial. Green arc = YES, coral arc = NO, the needle
 * points at the boundary (the market's probability). Geometry matches app/icon.svg.
 */
const C = 2 * Math.PI * 11; // ring circumference at r = 11
const P = 0.62; // illustrative probability
const GAP = 6; // visual gap between arcs, incl. round caps

export function Logo({ size = 26, title = "Brier" }: { size?: number; title?: string }) {
  const theta = ((-90 + 360 * P) * Math.PI) / 180;
  const nx = 16 + 6.6 * Math.cos(theta);
  const ny = 16 + 6.6 * Math.sin(theta);
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={title} className="logo">
      <g transform="rotate(-90 16 16)" fill="none" strokeWidth={5} strokeLinecap="round">
        <circle cx={16} cy={16} r={11} stroke="var(--yes)" strokeDasharray={`${P * C - GAP} ${C}`} strokeDashoffset={-GAP / 2} />
        <circle cx={16} cy={16} r={11} stroke="var(--no)" strokeDasharray={`${(1 - P) * C - GAP} ${C}`} strokeDashoffset={-(P * C + GAP / 2)} />
      </g>
      <line x1={16} y1={16} x2={nx} y2={ny} stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={16} cy={16} r={2.4} fill="currentColor" />
    </svg>
  );
}
