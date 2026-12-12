/* LineChart — multi-series line chart on Recharts. */
import React from "react";
import {
  LineChart as RLineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

export interface ChartSeries {
  name: string;
  color: string;
  data: number[];
}

export function LineChart({
  series,
  w = 620,
  h = 200,
  yMin = 0.6,
  yMax = 1.0,
  curve = "monotone",
  endDot = false,
}: {
  series: ChartSeries[];
  w?: number;
  h?: number;
  yMin?: number;
  yMax?: number;
  /** Line interpolation; "linear" keeps short histories from overshooting. */
  curve?: "monotone" | "linear";
  /** Mark the latest point of each series with a dot. */
  endDot?: boolean;
}) {
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + 1e-9; v += 0.1) ticks.push(Math.round(v * 10) / 10);
  const n = series[0]?.data.length ?? 0;
  const rows = Array.from({ length: n }, (_, i) => {
    const row: Record<string, number> = { i };
    series.forEach((s) => {
      row[s.name] = s.data[i] ?? 0;
    });
    return row;
  });
  return (
    <div style={{ width: "100%", maxWidth: w, height: h }}>
      <ResponsiveContainer width="100%" height="100%">
        <RLineChart data={rows} margin={{ top: 14, right: 14, bottom: 8, left: -10 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="i" hide />
          <YAxis
            domain={[yMin, yMax]}
            ticks={ticks}
            tick={{ fontSize: 12, fill: "var(--text-muted)" }}
            tickFormatter={(v: number) => v.toFixed(1)}
            axisLine={false}
            tickLine={false}
            width={38}
          />
          {series.map((s) => (
            <Line
              key={s.name}
              type={curve}
              dataKey={s.name}
              stroke={s.color}
              strokeWidth={2}
              dot={
                endDot
                  ? (p: { cx?: number; cy?: number; index?: number }) =>
                      p.index === n - 1 && p.cx != null && p.cy != null ? (
                        <circle key={`${s.name}-end`} cx={p.cx} cy={p.cy} r={4} fill={s.color} />
                      ) : (
                        <g key={`${s.name}-${p.index}`} />
                      )
                  : false
              }
              isAnimationActive={false}
            />
          ))}
        </RLineChart>
      </ResponsiveContainer>
    </div>
  );
}
