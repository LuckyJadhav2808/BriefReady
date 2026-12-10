import { cache } from "react";
import { and, desc, eq, inArray } from "drizzle-orm";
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

/**
 * Single source of truth for loading a project's full workspace bundle.
 * Wrapped in React.cache() so RSC layouts and loaders deduplicate per request.
 */
export const loadProjectBundle = cache(async (projectId: string, userId: string) => {
  const rows = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);

  if (!rows.length) return null;
  const project = rows[0];

  const [
    sources,
    reqs,
    qs,
    dels,
    briefs,
    baselines,
    runs,
    activity,
    scopeReqs,
    checklistItems,
  ] = await Promise.all([
    db.select().from(sourceRequests).where(eq(sourceRequests.projectId, projectId)),
    db
      .select()
      .from(requirements)
      .where(eq(requirements.projectId, projectId))
      .orderBy(requirements.position, requirements.createdAt),
    db
      .select()
      .from(clarificationQuestions)
      .where(eq(clarificationQuestions.projectId, projectId))
      .orderBy(clarificationQuestions.position, clarificationQuestions.createdAt),
    db
      .select()
      .from(deliverables)
      .where(eq(deliverables.projectId, projectId))
      .orderBy(deliverables.position, deliverables.createdAt),
    db
      .select()
      .from(projectBriefs)
      .where(eq(projectBriefs.projectId, projectId))
      .orderBy(desc(projectBriefs.version))
      .limit(1),
    db
      .select()
      .from(baselineVersions)
      .where(eq(baselineVersions.projectId, projectId))
      .orderBy(desc(baselineVersions.version)),
    db
      .select()
      .from(analysisRuns)
      .where(eq(analysisRuns.projectId, projectId))
      .orderBy(desc(analysisRuns.createdAt))
      .limit(5),
    db
      .select()
      .from(activityLogs)
      .where(eq(activityLogs.projectId, projectId))
      .orderBy(desc(activityLogs.createdAt))
      .limit(30),
    db
      .select()
      .from(scopeRequests)
      .where(eq(scopeRequests.projectId, projectId))
      .orderBy(desc(scopeRequests.createdAt)),
    db
      .select()
      .from(clientChecklistItems)
      .where(eq(clientChecklistItems.projectId, projectId))
      .orderBy(clientChecklistItems.position, clientChecklistItems.createdAt),
  ]);

  const delIds = dels.map((d) => d.id);
  const scopeReqIds = scopeReqs.map((s) => s.id);

  const [criteria, scopeItemRows] = await Promise.all([
    delIds.length
      ? db
          .select()
          .from(acceptanceCriteria)
          .where(inArray(acceptanceCriteria.deliverableId, delIds))
          .orderBy(acceptanceCriteria.position)
      : Promise.resolve([]),
    scopeReqIds.length
      ? db
          .select()
          .from(scopeItems)
          .where(inArray(scopeItems.requestId, scopeReqIds))
          .orderBy(scopeItems.position, scopeItems.createdAt)
      : Promise.resolve([]),
  ]);

  return {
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
  };
});
