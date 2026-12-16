import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { HydrationBoundary, QueryClient, dehydrate } from "@tanstack/react-query";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/api";
import { loadProjectBundle } from "@/lib/project-loader";
import { NavList } from "@/components/nav";
import {
  ProjectShell,
  type ProjectNavGroup,
} from "@/components/app/project-sidebar";

function toSerializable<T>(value: T): T {
  if (value instanceof Date) return value.toISOString() as unknown as T;
  if (Array.isArray(value)) return value.map(toSerializable) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = toSerializable(v);
    }
    return out as T;
  }
  return value;
}

export default async function ProjectLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const user = await getCurrentUser();
  if (!user) notFound();

  const bundle = await loadProjectBundle(id, user.id);
  if (!bundle) notFound();
  const { project } = bundle;

  const latest = bundle.baselines.length
    ? Math.max(...bundle.baselines.map((b) => b.version))
    : null;
  const reqCount = bundle.requirements.length;
  const openQCount = bundle.questions.filter((q) => q.status === "open").length;
  const delCount = bundle.deliverables.length;
  const scopeCount = bundle.scopeRequests.length;

  const queryClient = new QueryClient();
  queryClient.setQueryData(
    [`/api/projects/${id}`],
    toSerializable(bundle),
  );

  const groups: ProjectNavGroup[] = [
    {
      title: "Scope & Clarity",
      items: [
        { href: `/app/projects/${id}`, label: "Client Request", icon: "request" },
        {
          href: `/app/projects/${id}/evidence`,
          label: "Requirements",
          icon: "requirements",
          badge: reqCount > 0 ? reqCount : undefined,
        },
        {
          href: `/app/projects/${id}/graph`,
          label: "Dependencies",
          icon: "dependencies",
        },
        {
          href: `/app/projects/${id}/questions`,
          label: "Open Questions",
          icon: "questions",
          badge: openQCount > 0 ? openQCount : undefined,
          tone: "amber",
        },
      ],
    },
    {
      title: "Plan & Build",
      items: [
        { href: `/app/projects/${id}/brief`, label: "Project Brief", icon: "brief" },
        {
          href: `/app/projects/${id}/deliverables`,
          label: "Tasks & Kanban",
          icon: "kanban",
          badge: delCount > 0 ? delCount : undefined,
        },
      ],
    },
    {
      title: "Lock & Protect",
      items: [
        {
          href: `/app/projects/${id}/baseline`,
          label: "Approved Baseline",
          icon: "baseline",
          badge: latest ? `v${latest}` : undefined,
          tone: "teal",
        },
        {
          href: `/app/projects/${id}/scopeguard`,
          label: "Scope Check",
          icon: "scopecheck",
          badge: scopeCount > 0 ? scopeCount : undefined,
        },
      ],
    },
  ];

  const mobileTabs = groups.flatMap((g) => g.items);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ProjectShell groups={groups}>
      {/* ---- Flush Project Header Bar (sticky on md+ only so mobile stays spacious) ---- */}
      <div className="no-print z-20 -mx-3.5 -mt-4 mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-surface/95 px-3.5 py-3 backdrop-blur-md sm:-mx-5 sm:-mt-6 sm:px-5 md:sticky md:top-[57px] md:-mx-8 md:-mt-8 md:mb-5 md:gap-4 md:px-8 md:py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-ink-3">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                project.status === "approved"
                  ? "bg-teal"
                  : project.status === "in_review"
                    ? "bg-amber"
                    : "bg-lavender"
              }`}
              aria-hidden
            />
            <Link
              href="/app/projects"
              className="font-medium transition-colors hover:text-ink"
            >
              Projects
            </Link>
            {project.client && (
              <>
                <span className="text-ink-4">/</span>
                <span className="truncate font-medium text-ink-2">
                  {project.client}
                </span>
              </>
            )}
          </div>
          <h1 className="mt-0.5 truncate font-display text-xl font-semibold leading-tight tracking-tight text-ink md:text-2xl">
            {project.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`mono rounded-full border px-3 py-1 text-[0.6875rem] font-semibold uppercase tracking-wider ${
              project.status === "approved"
                ? "border-teal/30 bg-teal-soft text-teal"
                : project.status === "in_review"
                  ? "border-amber/30 bg-amber-soft text-amber"
                  : "border-lavender/30 bg-lavender-soft text-lavender"
            }`}
          >
            {project.status === "approved"
              ? latest
                ? `Baseline v${latest} locked`
                : "Approved"
              : project.status === "in_review"
                ? "In review"
                : "Draft"}
          </span>
          <Link
            href="/app/projects"
            className="hidden rounded-xl border border-rule bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink-2 transition-colors hover:border-ink hover:text-ink sm:inline-flex"
          >
            ← All projects
          </Link>
        </div>
      </div>

      {/* Mobile horizontal sub-section bar */}
      <div className="no-print -mx-3.5 mb-3 overflow-x-auto px-3.5 pb-1 sm:-mx-5 sm:px-5 lg:hidden">
        <div className="min-w-max">
          <NavList items={mobileTabs} orientation="horizontal" />
        </div>
      </div>

      <div className="mt-2 min-w-0">{children}</div>
    </ProjectShell>
    </HydrationBoundary>
  );
}
