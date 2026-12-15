import { Suspense } from "react";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  acceptanceCriteria,
  baselineVersions,
  clarificationQuestions,
  deliverables,
  projects,
  requirements,
  sourceRequests,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import {
  OverviewWorkspace,
  type OverviewDeliverableCard,
  type OverviewProjectCard,
} from "@/components/app/overview-workspace";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const allProjects = await db
    .select({
      id: projects.id,
      name: projects.name,
      client: projects.client,
      status: projects.status,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .where(eq(projects.userId, user.id))
    .orderBy(desc(projects.updatedAt));

  const ids = allProjects.map((r) => r.id);
  const projectNameById = new Map(allProjects.map((p) => [p.id, p.name]));

  const stats = {
    projects: allProjects.length,
    confirmed: 0,
    unclear: 0,
    missing: 0,
    open: 0,
    baselines: 0,
  };

  const reqByProject = new Map<string, number>();
  const reqBreakdownByProject = new Map<
    string,
    { confirmed: number; unclear: number; missing: number }
  >();
  const delByProject = new Map<string, number>();
  const baselineByProject = new Map<string, number>();
  const excerptByProject = new Map<string, string>();
  let allDeliverables: OverviewDeliverableCard[] = [];

  if (ids.length) {
    const [reqs, reqCounts, delRows, criteriaRows, open, bls, sources] =
      await Promise.all([
        db
          .select({
            c: requirements.classification,
            n: sql<number>`count(*)::int`,
          })
          .from(requirements)
          .where(inArray(requirements.projectId, ids))
          .groupBy(requirements.classification),
        db
          .select({
            pid: requirements.projectId,
            c: requirements.classification,
            n: sql<number>`count(*)::int`,
          })
          .from(requirements)
          .where(inArray(requirements.projectId, ids))
          .groupBy(requirements.projectId, requirements.classification),
        db
          .select({
            id: deliverables.id,
            projectId: deliverables.projectId,
            title: deliverables.title,
            description: deliverables.description,
            status: deliverables.status,
            priority: deliverables.priority,
          })
          .from(deliverables)
          .where(inArray(deliverables.projectId, ids))
          .orderBy(deliverables.position),
        db
          .select({
            deliverableId: acceptanceCriteria.deliverableId,
            done: acceptanceCriteria.done,
          })
          .from(acceptanceCriteria)
          .innerJoin(deliverables, eq(acceptanceCriteria.deliverableId, deliverables.id))
          .where(inArray(deliverables.projectId, ids)),
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(clarificationQuestions)
          .where(
            and(
              inArray(clarificationQuestions.projectId, ids),
              eq(clarificationQuestions.status, "open"),
            ),
          ),
        db
          .select({
            pid: baselineVersions.projectId,
            v: sql<number>`max(${baselineVersions.version})::int`,
            n: sql<number>`count(*)::int`,
          })
          .from(baselineVersions)
          .where(inArray(baselineVersions.projectId, ids))
          .groupBy(baselineVersions.projectId),
        db
          .select({
            pid: sourceRequests.projectId,
            content: sourceRequests.content,
          })
          .from(sourceRequests)
          .where(inArray(sourceRequests.projectId, ids))
          .orderBy(sourceRequests.createdAt),
      ]);

    for (const r of reqs) {
      if (r.c === "confirmed") stats.confirmed = r.n;
      if (r.c === "unclear") stats.unclear = r.n;
      if (r.c === "missing") stats.missing = r.n;
    }
    for (const r of reqCounts) {
      reqByProject.set(r.pid, (reqByProject.get(r.pid) ?? 0) + r.n);
      const curr = reqBreakdownByProject.get(r.pid) ?? {
        confirmed: 0,
        unclear: 0,
        missing: 0,
      };
      if (r.c === "confirmed") curr.confirmed += r.n;
      else if (r.c === "unclear") curr.unclear += r.n;
      else if (r.c === "missing") curr.missing += r.n;
      reqBreakdownByProject.set(r.pid, curr);
    }
    for (const d of delRows) {
      delByProject.set(d.projectId, (delByProject.get(d.projectId) ?? 0) + 1);
    }

    const critStats = new Map<string, { total: number; done: number }>();
    for (const c of criteriaRows) {
      const curr = critStats.get(c.deliverableId) ?? { total: 0, done: 0 };
      curr.total += 1;
      if (c.done) curr.done += 1;
      critStats.set(c.deliverableId, curr);
    }

    allDeliverables = delRows.map((d) => {
      const c = critStats.get(d.id) ?? { total: 0, done: 0 };
      return {
        id: d.id,
        projectId: d.projectId,
        projectName: projectNameById.get(d.projectId) ?? "Project",
        title: d.title,
        description: d.description,
        status: d.status,
        priority: d.priority,
        criteriaTotal: c.total,
        criteriaDone: c.done,
      };
    });

    stats.open = open[0]?.n ?? 0;
    for (const b of bls) {
      baselineByProject.set(b.pid, b.v);
      stats.baselines += b.n;
    }
    for (const s of sources) {
      if (!excerptByProject.has(s.pid)) {
        excerptByProject.set(s.pid, s.content);
      }
    }
  }

  const projectCards: OverviewProjectCard[] = allProjects.map((p) => {
    const bd = reqBreakdownByProject.get(p.id) ?? {
      confirmed: 0,
      unclear: 0,
      missing: 0,
    };
    return {
      id: p.id,
      name: p.name,
      client: p.client,
      status: p.status,
      updatedAt: p.updatedAt.toISOString().slice(0, 10),
      reqCount: reqByProject.get(p.id) ?? 0,
      confirmed: bd.confirmed,
      unclear: bd.unclear,
      missing: bd.missing,
      delCount: delByProject.get(p.id) ?? 0,
      baselineVersion: baselineByProject.get(p.id) ?? null,
      excerpt:
        excerptByProject.get(p.id)?.trim() ||
        "Original client request stored immutably. Open the dossier to inspect traced requirements and scope.",
    };
  });

  const chartData = [
    { name: "Confirmed", count: stats.confirmed, color: "var(--teal)" },
    { name: "Unclear", count: stats.unclear, color: "var(--amber)" },
    { name: "Missing", count: stats.missing, color: "var(--coral)" },
    { name: "Open Qs", count: stats.open, color: "var(--lavender)" },
    { name: "Baselines", count: stats.baselines, color: "var(--ink)" },
  ];

  return (
    <Suspense fallback={<div className="py-12 text-sm text-ink-3">Loading overview…</div>}>
      <OverviewWorkspace
        userName={user.name}
        projects={projectCards}
        deliverables={allDeliverables}
        stats={stats}
        chartData={chartData}
      />
    </Suspense>
  );
}
