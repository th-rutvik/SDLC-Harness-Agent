import { useState, type ReactNode } from 'react';

import { Cell, Table } from './ui.js';

/** Reference palette (dataviz skill): series slot 1, hairline grid, recessive axis and ink. */
const SERIES = '#257de0';
const GRID = '#e7e7e7';
const AXIS = '#c2c2c2';
const INK = '#666666';

export interface Point {
  label: string;
  value: number;
  /** Optional reference value drawn as a dashed neutral line (the ideal burndown). */
  reference?: number;
  note?: string;
}

const W = 560;
const H = 220;
const PAD = { top: 16, right: 16, bottom: 28, left: 36 };

/** The next "nice" axis maximum (1, 2 or 5 × 10^k) at or above `value`. */
export function niceMax(value: number): number {
  if (Number.isNaN(value) || value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((m) => m * power >= value) ?? 10;
  return step * power;
}

type Kind = 'line' | 'bar';

function scale(points: readonly Point[], kind: Kind) {
  const max = niceMax(Math.max(0, ...points.map((p) => Math.max(p.value, p.reference ?? 0))));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const band = innerW / Math.max(1, points.length);
  const step = points.length > 1 ? innerW / (points.length - 1) : 0;
  const lineX = (i: number) => PAD.left + (points.length > 1 ? i * step : innerW / 2);
  return {
    max,
    x: kind === 'bar' ? (i: number) => PAD.left + band * i + band / 2 : lineX,
    y: (v: number) => PAD.top + innerH - (v / max) * innerH,
    band,
  };
}

const tick = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

function Axes({ max, y }: Readonly<{ max: number; y: (v: number) => number }>) {
  const ticks = [0, max / 2, max];
  return (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(t)}
            y2={y(t)}
            stroke={t === 0 ? AXIS : GRID}
            strokeWidth={1}
          />
          <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill={INK}>
            {tick(t)}
          </text>
        </g>
      ))}
    </g>
  );
}

function Tooltip({ point, x, unit }: Readonly<{ point: Point; x: number; unit: string }>) {
  const left = Math.min(Math.max(x - 70, 0), W - 140);
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-0 rounded border border-slate-200 bg-white px-2 py-1 text-xs shadow"
      style={{ left: `${String((left / W) * 100)}%` }}
    >
      <div className="font-medium text-slate-900">{point.label}</div>
      <div className="text-slate-600">
        {point.value} {unit}
        {point.reference === undefined ? '' : ` (ideal ${point.reference.toFixed(1)})`}
      </div>
      {point.note ? <div className="text-slate-500">{point.note}</div> : null}
    </div>
  );
}

function ChartFrame({
  title,
  unit,
  points,
  kind,
  children,
}: Readonly<{
  title: string;
  unit: string;
  points: readonly Point[];
  kind: Kind;
  children: (hover: number | null, setHover: (i: number | null) => void) => ReactNode;
}>) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const s = scale(points, kind);
  const hovered = hover === null ? undefined : points[hover];
  return (
    <figure>
      <figcaption className="mb-1 flex items-center justify-between text-sm font-medium text-slate-700">
        {title}
        <button
          type="button"
          className="text-xs text-slate-500 underline"
          onClick={() => {
            setTable((t) => !t);
          }}
        >
          {table ? 'Show chart' : 'Show table'}
        </button>
      </figcaption>
      {table ? (
        <Table
          head={['', unit, ...(points.some((p) => p.reference !== undefined) ? ['ideal'] : [])]}
        >
          {points.map((p) => (
            <tr key={p.label}>
              <Cell>{p.label}</Cell>
              <Cell>{p.value}</Cell>
              {p.reference === undefined ? null : <Cell>{p.reference.toFixed(1)}</Cell>}
            </tr>
          ))}
        </Table>
      ) : (
        <div className="relative max-w-2xl">
          <svg
            viewBox={`0 0 ${String(W)} ${String(H)}`}
            className="w-full"
            role="img"
            aria-label={title}
            onMouseLeave={() => {
              setHover(null);
            }}
          >
            <Axes max={s.max} y={s.y} />
            {children(hover, setHover)}
            {points.map((p, i) =>
              points.length <= 12 || i % Math.ceil(points.length / 8) === 0 ? (
                <text
                  key={p.label}
                  x={s.x(i)}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize={11}
                  fill={INK}
                >
                  {p.label}
                </text>
              ) : null,
            )}
          </svg>
          {hovered && hover !== null ? (
            <Tooltip point={hovered} x={s.x(hover)} unit={unit} />
          ) : null}
        </div>
      )}
    </figure>
  );
}

/** One line (remaining points) with a dashed neutral ideal line; crosshair on hover. */
export function LineChart({
  title,
  unit,
  points,
}: Readonly<{
  title: string;
  unit: string;
  points: readonly Point[];
}>) {
  const s = scale(points, 'line');
  const path = (get: (p: Point) => number | undefined) =>
    points
      .map((p, i) => ({ v: get(p), i }))
      .filter((d): d is { v: number; i: number } => d.v !== undefined)
      .map((d, k) => `${k === 0 ? 'M' : 'L'}${String(s.x(d.i))},${String(s.y(d.v))}`)
      .join(' ');
  return (
    <ChartFrame title={title} unit={unit} points={points} kind="line">
      {(hover, setHover) => (
        <g>
          <path
            d={path((p) => p.reference)}
            fill="none"
            stroke={AXIS}
            strokeWidth={2}
            strokeDasharray="4 4"
          />
          <path
            d={path((p) => p.value)}
            fill="none"
            stroke={SERIES}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {hover === null ? null : (
            <line
              x1={s.x(hover)}
              x2={s.x(hover)}
              y1={PAD.top}
              y2={H - PAD.bottom}
              stroke={AXIS}
              strokeWidth={1}
            />
          )}
          {points.map((p, i) => (
            <g key={p.label}>
              <circle
                cx={s.x(i)}
                cy={s.y(p.value)}
                r={hover === i ? 5 : 4}
                fill={SERIES}
                stroke="#fff"
                strokeWidth={2}
              />
              <rect
                x={s.x(i) - s.band / 2}
                y={PAD.top}
                width={s.band}
                height={H - PAD.top - PAD.bottom}
                fill="transparent"
                onMouseEnter={() => {
                  setHover(i);
                }}
              />
            </g>
          ))}
        </g>
      )}
    </ChartFrame>
  );
}

/** Bars anchored to the baseline, 4px rounded tops, a surface gap between bars. */
export function BarChart({
  title,
  unit,
  points,
}: Readonly<{
  title: string;
  unit: string;
  points: readonly Point[];
}>) {
  const s = scale(points, 'bar');
  const width = Math.max(8, Math.min(48, s.band - 2 - s.band * 0.4));
  return (
    <ChartFrame title={title} unit={unit} points={points} kind="bar">
      {(hover, setHover) => (
        <g>
          {points.map((p, i) => {
            const x = PAD.left + s.band * i + (s.band - width) / 2;
            const y = s.y(p.value);
            const h = Math.max(0, s.y(0) - y);
            const r = Math.min(4, h / 2, width / 2);
            const d = `M${String(x)},${String(s.y(0))} V${String(y + r)} Q${String(x)},${String(y)} ${String(x + r)},${String(y)} H${String(x + width - r)} Q${String(x + width)},${String(y)} ${String(x + width)},${String(y + r)} V${String(s.y(0))} Z`;
            return (
              <g
                key={p.label}
                onMouseEnter={() => {
                  setHover(i);
                }}
              >
                <path d={d} fill={SERIES} opacity={hover === null || hover === i ? 1 : 0.6} />
                <rect
                  x={PAD.left + s.band * i}
                  y={PAD.top}
                  width={s.band}
                  height={H - PAD.top - PAD.bottom}
                  fill="transparent"
                />
              </g>
            );
          })}
        </g>
      )}
    </ChartFrame>
  );
}
