'use client';

import { useState } from 'react';

type Point = { day: string; value: number };

function shortDay(day: string): string {
  return new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/**
 * Single-series daily bar chart (one bar per day), with a hover tooltip and a
 * table fallback for screen readers. Bars are anchored to the baseline.
 */
export function DailyBars({ title, unit, points }: { title: string; unit: string; points: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.value));
  const total = points.reduce((s, p) => s + p.value, 0);
  const active = hover === null ? null : points[hover];

  return (
    <div className="relative">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
        <span className="text-xs text-slate-500">
          {active ? (
            <>
              <span className="font-semibold text-slate-900">{active.value}</span> {unit} on{' '}
              {shortDay(active.day)}
            </>
          ) : (
            <>
              <span className="font-semibold text-slate-900">{total}</span> {unit} in {points.length} days
            </>
          )}
        </span>
      </div>

      <div className="relative h-36" aria-hidden onMouseLeave={() => setHover(null)}>
        {/* Recessive gridlines: max and half */}
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-slate-100" />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100" />
        <span className="pointer-events-none absolute -top-2 left-0 bg-white pr-1 text-[10px] text-slate-400">
          {max}
        </span>
        <div className="absolute inset-0 flex items-end gap-0.5 border-b border-slate-200">
          {points.map((p, i) => (
            // Full-height hit target, wider than the visible bar.
            <div
              key={p.day}
              className="flex h-full flex-1 cursor-default items-end"
              onMouseEnter={() => setHover(i)}
            >
              <div
                className={`w-full rounded-t ${hover === i ? 'bg-brand-700' : 'bg-brand-500'}`}
                style={{ height: p.value === 0 ? 0 : `max(2px, ${(p.value / max) * 100}%)` }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-400" aria-hidden>
        <span>{shortDay(points[0]?.day ?? '')}</span>
        <span>{shortDay(points[Math.floor(points.length / 2)]?.day ?? '')}</span>
        <span>Today</span>
      </div>

      {/* A <table> never shrinks below its rows, so the 1px sr-only box goes on a div. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th>Day</th>
              <th>{unit}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.day}>
                <td>{p.day}</td>
                <td>{p.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
