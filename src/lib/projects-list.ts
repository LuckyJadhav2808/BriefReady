import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  clarificationQuestions,
  deliverables,
  projects,
  requirements,
} from "@/db/schema";

export interface ProjectListRow {
  id: string;
  name: string;
  client: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  counts: {
    confirmed: number;
    unclear: number;
    missing: number;
    openQuestions: number;
    deliverables: number;
  } | null;
}

/**
 * Fetch all projects for a user with aggregated requirement, question, and
 * deliverable counts in a single parallel SQL round-trip.
 */
export async function listProjectsForUser(userId: string): Promise<ProjectListRow[]> {
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      client: projects.client,
      status: projects.status,
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.updatedAt));

  if (!rows.length) return [];

  const ids = rows.map((r) => r.id);
  const summary: Record<string, NonNullable<ProjectListRow["counts"]>> = {};
  for (const r of rows) {
    summary[r.id] = {
      confirmed: 0,
      unclear: 0,
      missing: 0,
      openQuestions: 0,
      deliverables: 0,
    };
  }

  const [reqAgg, openAgg, delAgg] = await Promise.all([
    db
      .select({
        projectId: requirements.projectId,
        classification: requirements.classification,
        n: sql<number>`count(*)::int`,
      })
      .from(requirements)
      .where(inArray(requirements.projectId, ids))
      .groupBy(requirements.projectId, requirements.classification),
    db
      .select({
        projectId: clarificationQuestions.projectId,
        n: sql<number>`count(*)::int`,
      })
      .from(clarificationQuestions)
      .where(
        and(
          inArray(clarificationQuestions.projectId, ids),
          eq(clarificationQuestions.status, "open"),
        ),
      )
      .groupBy(clarificationQuestions.projectId),
    db
      .select({
        projectId: deliverables.projectId,
        n: sql<number>`count(*)::int`,
      })
      .from(deliverables)
      .where(inArray(deliverables.projectId, ids))
      .groupBy(deliverables.projectId),
  ]);

  for (const r of reqAgg) {
    const s = summary[r.projectId];
    if (!s) continue;
    if (r.classification === "confirmed") s.confirmed = r.n;
    else if (r.classification === "unclear") s.unclear = r.n;
    else if (r.classification === "missing") s.missing = r.n;
  }
  for (const q of openAgg) {
    if (summary[q.projectId]) summary[q.projectId].openQuestions = q.n;
  }
  for (const d of delAgg) {
    if (summary[d.projectId]) summary[d.projectId].deliverables = d.n;
  }

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    client: r.client,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    counts: summary[r.id] ?? null,
  }));
}
