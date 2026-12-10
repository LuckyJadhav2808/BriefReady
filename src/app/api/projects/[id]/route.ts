import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  projects,
  sourceRequests,
  requirements,
  clarificationQuestions,
  deliverables,
  acceptanceCriteria,
  projectBriefs,
  baselineVersions,
  scopeRequests,
  scopeItems,
  clientChecklistItems,
  activityLogs,
  analysisRuns,
} from "@/db/schema";
import { parse, route, json, requireUser, ApiError, assertUuid } from "@/lib/api";

async function loadProject(projectId: string, userId: string) {
  assertUuid(projectId, "project");
  const rows = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);
  if (!rows.length) throw new ApiError(404, "That project does not exist.");
  return rows[0];
}

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const project = await loadProject(id, user.id);

  const [sources, reqs, qs, dels, briefs, baselines, runs, activity, scopeReqs, checklistItems] =
    await Promise.all([
      db.select().from(sourceRequests).where(eq(sourceRequests.projectId, id)),
      db
        .select()
        .from(requirements)
        .where(eq(requirements.projectId, id))
        .orderBy(requirements.position, requirements.createdAt),
      db
        .select()
        .from(clarificationQuestions)
        .where(eq(clarificationQuestions.projectId, id))
        .orderBy(clarificationQuestions.position, clarificationQuestions.createdAt),
      db
        .select()
        .from(deliverables)
        .where(eq(deliverables.projectId, id))
        .orderBy(deliverables.position, deliverables.createdAt),
      db
        .select()
        .from(projectBriefs)
        .where(eq(projectBriefs.projectId, id))
        .orderBy(desc(projectBriefs.version))
        .limit(1),
      db
        .select()
        .from(baselineVersions)
        .where(eq(baselineVersions.projectId, id))
        .orderBy(desc(baselineVersions.version)),
      db
        .select()
        .from(analysisRuns)
        .where(eq(analysisRuns.projectId, id))
        .orderBy(desc(analysisRuns.createdAt))
        .limit(5),
      db
        .select()
        .from(activityLogs)
        .where(eq(activityLogs.projectId, id))
        .orderBy(desc(activityLogs.createdAt))
        .limit(30),
      db.select().from(scopeRequests).where(eq(scopeRequests.projectId, id)).orderBy(desc(scopeRequests.createdAt)),
      db
        .select()
        .from(clientChecklistItems)
        .where(eq(clientChecklistItems.projectId, id))
        .orderBy(clientChecklistItems.position, clientChecklistItems.createdAt),
    ]);

  const delIds = dels.map((d) => d.id);
  const criteria = delIds.length
    ? await db
        .select()
        .from(acceptanceCriteria)
        .where(
          z_in(delIds),
        )
        .orderBy(acceptanceCriteria.position)
    : [];

  const scopeItemRows = scopeReqs.length
    ? await db
        .select()
        .from(scopeItems)
        .where(z_scope(scopeReqs.map((s) => s.id)))
        .orderBy(scopeItems.position, scopeItems.createdAt)
    : [];

  return json({
    project,
    sources,
    requirements: reqs,
    questions: qs,
    deliverables: dels,
    criteria,
    brief: briefs[0] ?? null,
    baselines,
    scopeRequests: scopeReqs,
    scopeItems: scopeItemRows,
    checklistItems,
    runs,
    activity,
  });
});

export const PATCH = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await loadProject(id, user.id);
  const body = parse(
    z.object({
      name: z.string().min(2).max(160).optional(),
      client: z.string().max(160).optional(),
      status: z.enum(["draft", "in_review", "approved"]).optional(),
    }),
    await req.json(),
  );
  const [updated] = await db
    .update(projects)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(projects.id, id))
    .returning();
  return json({ project: updated });
});

export const DELETE = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await loadProject(id, user.id);
  await db.delete(projects).where(eq(projects.id, id));
  return json({ ok: true });
});

/* helpers kept local to avoid widening the public API surface */
import { inArray, type SQL } from "drizzle-orm";
function z_in(ids: string[]): SQL {
  return inArray(acceptanceCriteria.deliverableId, ids);
}
function z_scope(ids: string[]): SQL {
  return inArray(scopeItems.requestId, ids);
}
