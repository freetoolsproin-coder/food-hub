import React from 'react';

// A kolam, the rice-flour pattern drawn at South Indian doorways, built from rings of petals and dots.
const C = 400;
const at = (r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`; };
const petal = (deg, inner, outer, spread) => `M${at(inner, deg)}C${at(inner + (outer - inner) * 0.35, deg - spread)} ${at(inner + (outer - inner) * 0.8, deg - spread * 0.7)} ${at(outer, deg)}C${at(inner + (outer - inner) * 0.8, deg + spread * 0.7)} ${at(inner + (outer - inner) * 0.35, deg + spread)} ${at(inner, deg)}`;
const ring = (n, inner, outer, spread, turn = 0) => Array.from({ length: n }, (_, i) => petal((i * 360) / n + turn, inner, outer, spread)).join('');
const arcs = (n, r, bump) => { let d = `M${at(r, 0)}`; for (let i = 0; i < n; i += 1) d += `Q${at(r + bump, ((i + 0.5) * 360) / n)} ${at(r, ((i + 1) * 360) / n)}`; return d; };
const lines = [ring(8, 14, 92, 24), ring(8, 50, 132, 15, 22.5), arcs(16, 138, 34), ring(16, 158, 232, 9, 11.25), ring(16, 172, 212, 4, 11.25), arcs(32, 240, 22), ring(32, 254, 322, 4.6, 5.625), arcs(32, 328, 26), ring(16, 344, 394, 5)];
const dots = [[8, 104, 0], [16, 148, 0], [16, 226, 0], [32, 268, 0], [32, 336, 5.625], [16, 372, 11.25]].flatMap(([n, r, turn]) => Array.from({ length: n }, (_, i) => at(r, (i * 360) / n + turn).split(' ')));

export default function Kolam() {
  return (
    <svg className="kolam" viewBox="0 0 800 800" aria-hidden="true" focusable="false">
      {lines.map((d, i) => <path key={i} d={d} pathLength="1" style={{ '--i': i }} />)}
      <g>{dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.4" />)}</g>
    </svg>
  );
}
