import React from "react";
import { light } from "../tokens";

/** The Brier dial, same geometry as app/components/Logo.tsx. `p` animates the arcs. */
export const Logo: React.FC<{ size?: number; p?: number; ink?: string; yes?: string; no?: string; draw?: number }> = ({
  size = 26, p = 0.62, ink = light.ink, yes = light.yes, no = light.no, draw = 1,
}) => {
  const C = 2 * Math.PI * 11;
  const GAP = 6;
  const theta = ((-90 + 360 * p) * Math.PI) / 180;
  const nx = 16 + 6.6 * Math.cos(theta);
  const ny = 16 + 6.6 * Math.sin(theta);
  const yLen = Math.max(0, (p * C - GAP) * draw);
  const nLen = Math.max(0, ((1 - p) * C - GAP) * draw);
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <g transform="rotate(-90 16 16)" fill="none" strokeWidth={5} strokeLinecap="round">
        <circle cx={16} cy={16} r={11} stroke={yes} strokeDasharray={`${yLen} ${C}`} strokeDashoffset={-GAP / 2} />
        <circle cx={16} cy={16} r={11} stroke={no} strokeDasharray={`${nLen} ${C}`} strokeDashoffset={-(p * C + GAP / 2)} />
      </g>
      <line x1={16} y1={16} x2={nx} y2={ny} stroke={ink} strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={16} cy={16} r={2.4} fill={ink} />
    </svg>
  );
};
