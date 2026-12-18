"use client";

import { useEffect, useRef, useState } from "react";
import { fmtDate } from "@/lib/date-format";

export type ChartPoint = { date: string; clicks: number; impressions: number; ctr: number; position: number | null };

const SERIES = "#2a78d6";
const GRID = "#e5e7eb";
const AXIS_TEXT = "#6b7280";
const PANEL_H = 170;
const PAD = { top: 30, right: 12, bottom: 4, left: 48 };
const X_AXIS_H = 22;

/** 0 and 3-4 round whole-number steps up to at least max. */
function niceTicks(max: number) {
  if (max <= 0) return [0, 1];
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow);
  const ticks = [];
  for (let v = 0; v < max + step; v += step) ticks.push(v);
  return ticks;
}

const fmtNum = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : n.toLocaleString());
const fmtDay = (d: string) => fmtDate(d);

/**
 * Daily Search Console clicks and impressions as two stacked line charts on one time axis
 * (two scales, so two charts, never a dual axis). One crosshair and one tooltip cover both.
 */
export function PerfChart({ points }: { points: ChartPoint[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = points.length;
  const plotW = width - PAD.left - PAD.right;
  const x = (i: number) => PAD.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const panels = (["clicks", "impressions"] as const).map((key, pi) => {
    const ticks = niceTicks(Math.max(...points.map((p) => p[key]), 0));
    const top = pi * PANEL_H;
    const h = PANEL_H - PAD.top - PAD.bottom;
    const y = (v: number) => top + PAD.top + h - (v / ticks[ticks.length - 1]) * h;
    const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");
    return { key, label: key === "clicks" ? "Clicks per day" : "Impressions per day", ticks, top, y, d };
  });
  const height = PANEL_H * 2 + X_AXIS_H;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 90))));

  const pick = (clientX: number) => {
    const r = wrap.current!.getBoundingClientRect();
    const i = Math.round(((clientX - r.left - PAD.left) / plotW) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };
  const h = hover !== null ? points[hover] : null;

  return (
    <div
      ref={wrap}
      className="relative select-none outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      tabIndex={0}
      aria-label="Daily clicks and impressions. Use the left and right arrow keys to read each day."
      onPointerMove={(e) => pick(e.clientX)}
      onPointerLeave={() => setHover(null)}
      onFocus={() => setHover((v) => v ?? n - 1)}
      onBlur={() => setHover(null)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") setHover((v) => Math.max(0, (v ?? n) - 1));
        if (e.key === "ArrowRight") setHover((v) => Math.min(n - 1, (v ?? -1) + 1));
      }}
    >
      <svg width={width} height={height} role="img" aria-hidden className="block overflow-visible">
        {panels.map((p) => (
          <g key={p.key}>
            <text x={PAD.left} y={p.top + 16} fontSize={12} fontWeight={600} fill="#111827">
              {p.label}
            </text>
            {p.ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={p.y(t)} y2={p.y(t)} stroke={t === 0 ? "#d1d5db" : GRID} strokeWidth={1} />
                {t > 0 && (
                  <text x={PAD.left - 6} y={p.y(t) + 4} fontSize={11} textAnchor="end" fill={AXIS_TEXT}>
                    {fmtNum(t)}
                  </text>
                )}
              </g>
            ))}
            <path d={p.d} fill="none" stroke={SERIES} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {h && hover !== null && (
              <circle cx={x(hover)} cy={p.y(h[p.key])} r={4} fill={SERIES} stroke="#fff" strokeWidth={2} />
            )}
          </g>
        ))}
        {points.map((p, i) =>
          // Count back from the newest day so the last day always has a label.
          (n - 1 - i) % labelEvery === 0 ? (
            <text key={p.date} x={x(i)} y={PANEL_H * 2 + 15} fontSize={11} textAnchor={i === n - 1 ? "end" : "middle"} fill={AXIS_TEXT}>
              {fmtDay(p.date)}
            </text>
          ) : null,
        )}
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PANEL_H * 2 - PAD.bottom} stroke="#9ca3af" strokeWidth={1} />
        )}
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute top-6 z-10 w-44 rounded-md border border-gray-200 bg-white px-3 py-2 text-xs shadow-md"
          style={x(hover) > width / 2 ? { right: width - x(hover) + 10 } : { left: x(hover) + 10 }}
        >
          <div className="mb-1 text-gray-500">{fmtDay(h.date)}</div>
          <Row label="Clicks" value={h.clicks.toLocaleString()} />
          <Row label="Impressions" value={h.impressions.toLocaleString()} />
          <Row label="CTR" value={`${(h.ctr * 100).toFixed(1)}%`} />
          <Row label="Avg position" value={h.position ? h.position.toFixed(1) : "-"} />
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-gray-500">{label}</span>
      <span className="font-semibold text-gray-900">{value}</span>
    </div>
  );
}

/** A tiny trend line for one page (no axis). The last day gets a dot. */
export function Sparkline({ values, title }: { values: number[]; title: string }) {
  const w = 84;
  const h = 22;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * (w - 4) + 2, h - 2 - (v / max) * (h - 4)] as const);
  const last = pts[pts.length - 1];
  return (
    <svg width={w} height={h} className="inline-block align-middle">
      <title>{title}</title>
      <path d={pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("")} fill="none" stroke={SERIES} strokeWidth={1.5} />
      {last && <circle cx={last[0]} cy={last[1]} r={2.5} fill={SERIES} />}
    </svg>
  );
}
