"use client";

import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface OverviewChartDatum {
  name: string;
  count: number;
  color: string;
}

export function OverviewChart({ data }: { data: OverviewChartDatum[] }) {
  const total = data.reduce((acc, d) => acc + d.count, 0);
  if (total === 0) return null;

  return (
    <div className="mt-8 rounded-2xl border border-rule bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="label text-ink-4">Scope &amp; Readiness Distribution</div>
          <p className="mt-1 text-xs text-ink-3">
            Live breakdown across all requirements, open questions, and locked baselines.
          </p>
        </div>
        <span className="mono text-xs text-ink-4">{total} total items</span>
      </div>
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
            <XAxis
              dataKey="name"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--ink-3)" }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--ink-4)" }}
            />
            <Tooltip
              cursor={{ fill: "var(--surface-2)" }}
              contentStyle={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--rule)",
                borderRadius: "0.75rem",
                fontSize: "12px",
                color: "var(--ink)",
              }}
            />
            <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={52}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
