"use client";

import {
  Bar,
  BarChart,
  Cell,
  Legend,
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

export interface ProjectHealthDatum {
  id: string;
  name: string;
  confirmed: number;
  unclear: number;
  missing: number;
}

export function ProjectHealthChart({
  projects,
}: {
  projects: ProjectHealthDatum[];
}) {
  const rows = [...projects]
    .filter((p) => p.confirmed + p.unclear + p.missing > 0)
    .sort((a, b) => b.unclear + b.missing - (a.unclear + a.missing))
    .slice(0, 10)
    .map((p) => ({
      name: p.name.length > 26 ? `${p.name.slice(0, 24)}…` : p.name,
      Confirmed: p.confirmed,
      Unclear: p.unclear,
      Missing: p.missing,
    }));

  if (rows.length === 0) return null;
  const chartHeight = Math.max(180, rows.length * 46 + 48);

  return (
    <div className="mt-6 rounded-2xl border border-rule bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="label text-ink-4">Project Health Comparison</div>
          <p className="mt-1 text-xs text-ink-3">
            Stacked requirements per project, ordered with the highest unresolved scope risk at the top.
          </p>
        </div>
        <span className="mono text-xs text-ink-4">{rows.length} active projects</span>
      </div>
      <div style={{ height: chartHeight }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
          >
            <XAxis
              type="number"
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--ink-4)" }}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={155}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--ink-2)" }}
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
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar
              dataKey="Confirmed"
              stackId="a"
              fill="var(--teal)"
              barSize={20}
              isAnimationActive={false}
            />
            <Bar
              dataKey="Unclear"
              stackId="a"
              fill="var(--amber)"
              barSize={20}
              isAnimationActive={false}
            />
            <Bar
              dataKey="Missing"
              stackId="a"
              fill="var(--coral)"
              radius={[0, 6, 6, 0]}
              barSize={20}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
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
            <Bar
              dataKey="count"
              radius={[6, 6, 0, 0]}
              maxBarSize={52}
              isAnimationActive={false}
            >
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
