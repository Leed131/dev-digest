/* MetricBar — thin progress bar + percent (design 2/3 runs tables). */
import React from "react";
import { pct } from "./helpers";

export function MetricBar({ value, color, label }: { value: number | null; color: string; label: string }) {
  const w = value == null ? 0 : Math.max(0, Math.min(1, value)) * 100;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={value == null ? undefined : Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{ display: "flex", alignItems: "center", gap: 12 }}
    >
      <div style={{ flex: 1, height: 6, borderRadius: 3, background: "var(--bg-hover)", overflow: "hidden", minWidth: 60 }}>
        <div style={{ width: `${w}%`, height: "100%", background: color, borderRadius: 3 }} />
      </div>
      <span className="mono tnum" style={{ fontSize: 13, color: "var(--text-secondary)", width: 38, textAlign: "right" }}>
        {pct(value)}
      </span>
    </div>
  );
}
