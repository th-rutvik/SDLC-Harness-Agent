import { useState } from 'react';

import type { Point } from './charts.js';

const SERIES = '#257de0';

/**
 * Ranked horizontal bars for many categories (long names stay readable). One series, so no
 * legend; the value sits at the end of each bar like a table row, and hover highlights it.
 */
export function HBarList({
  title,
  points,
  format,
}: Readonly<{ title: string; points: readonly Point[]; format: (n: number) => string }>) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(...points.map((p) => p.value), 0) || 1;
  return (
    <figure>
      <figcaption className="mb-2 text-sm font-medium text-slate-700">{title}</figcaption>
      <ul
        className="space-y-1 text-xs"
        onMouseLeave={() => {
          setHover(null);
        }}
      >
        {points.map((p) => (
          <li
            key={p.label}
            className={`grid grid-cols-[9rem_1fr_4rem] items-center gap-2 rounded px-1 ${hover === p.label ? 'bg-slate-50' : ''}`}
            onMouseEnter={() => {
              setHover(p.label);
            }}
          >
            <span className="truncate text-slate-700" title={p.label}>
              {p.label}
            </span>
            <span className="h-2.5">
              <span
                className="block h-2.5 rounded-r"
                style={{
                  width: `${String(Math.max(1, (p.value / max) * 100))}%`,
                  background: SERIES,
                }}
              />
            </span>
            <span className="text-right tabular-nums text-slate-600">{format(p.value)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
