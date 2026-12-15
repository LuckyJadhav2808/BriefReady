"use client";

import Link from "next/link";
import { BarChart3 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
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
    <div className="flex h-full flex-col justify-between rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)]">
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
            <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="var(--rule)" />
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
              radius={[6, 6, 6, 6]}
              barSize={16}
              isAnimationActive={false}
            />
            <Bar
              dataKey="Unclear"
              stackId="a"
              fill="var(--amber)"
              radius={[6, 6, 6, 6]}
              barSize={16}
              isAnimationActive={false}
            />
            <Bar
              dataKey="Missing"
              stackId="a"
              fill="var(--coral)"
              radius={[6, 6, 6, 6]}
              barSize={16}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function ChartEmptyState() {
  return (
    <div className="relative mt-6 overflow-hidden rounded-2xl border border-rule bg-surface p-6">
      {/* Subtle ghost bar silhouette */}
      <div
        aria-hidden
        className="pointer-events-none flex h-52 items-end justify-around gap-4 px-6 pb-4 opacity-45"
      >
        {[58, 82, 40, 70, 32].map((h, i) => (
          <div key={i} className="flex w-14 flex-col items-center gap-2">
            <div
              className="w-full rounded-t-lg bg-surface-2"
              style={{ height: `${h}%` }}
            />
            <div className="h-2 w-10 rounded bg-surface-2" />
          </div>
        ))}
      </div>

      {/* Centered actionable prompt */}
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/75 px-4 text-center backdrop-blur-[1px]">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-rule bg-surface-2 text-ink-3">
          <BarChart3 className="h-5 w-5" />
        </span>
        <h3 className="mt-3 font-display text-lg font-semibold text-ink">
          No scope analytics yet
        </h3>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-3">
          Paste your first client request or transcript to populate project health,
          clarity distribution, and baseline metrics.
        </p>
        <Link
          href="/app/projects/new"
          className="mt-4 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-bg transition-transform hover:-translate-y-px"
        >
          + Create first brief
        </Link>
      </div>
    </div>
  );
}

export function OverviewChart({ data }: { data: OverviewChartDatum[] }) {
  const total = data.reduce((acc, d) => acc + d.count, 0);
  if (total === 0) return null;

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-sm)]">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="label text-ink-4">Scope &amp; Readiness Distribution</div>
          <p className="mt-1 text-xs text-ink-3">
            Live breakdown across all requirements, open questions, and locked baselines.
          </p>
        </div>
        <span className="mono text-xs text-ink-4">{total} total items</span>
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--rule)" />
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
              radius={[12, 12, 12, 12]}
              maxBarSize={36}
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
