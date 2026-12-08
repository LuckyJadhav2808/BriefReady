import { z } from "zod";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  baselineVersions,
  projects,
  projectBriefs,
  requirements,
  deliverables,
  acceptanceCriteria,
  clarificationQuestions,
  sourceRequests,
  activityLogs,
} from "@/db/schema";
import { parse, route, json, requireUser, ApiError, rateLimit, assertProjectOwnership } from "@/lib/api";

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  const [versions, brief, reqs, dels, qs, sources] = await Promise.all([
    db
      .select()
      .from(baselineVersions)
      .where(eq(baselineVersions.projectId, id))
      .orderBy(desc(baselineVersions.version)),
    db
      .select()
      .from(projectBriefs)
      .where(eq(projectBriefs.projectId, id))
      .orderBy(desc(projectBriefs.version))
      .limit(1),
    db.select().from(requirements).where(eq(requirements.projectId, id)),
    db.select().from(deliverables).where(eq(deliverables.projectId, id)),
    db
      .select()
      .from(clarificationQuestions)
      .where(eq(clarificationQuestions.projectId, id)),
    db
      .select()
      .from(sourceRequests)
      .where(eq(sourceRequests.projectId, id))
      .orderBy(sourceRequests.createdAt)
      .limit(1),
  ]);

  const delIds = dels.map((d) => d.id);
  const criteria = delIds.length
    ? await db
        .select()
        .from(acceptanceCriteria)
        .where(inArrayCriteria(delIds))
        .orderBy(acceptanceCriteria.position)
    : [];

  const openQuestions = qs.filter((q) => q.status === "open");

  return json({
    latest: versions[0] ?? null,
    versions,
    brief: brief[0] ?? null,
    requirements: reqs,
    deliverables: dels,
    criteria,
    openQuestions,
    source: sources[0] ?? null,
    readiness: {
      confirmed: reqs.filter((r) => r.classification === "confirmed").length,
      unclear: reqs.filter((r) => r.classification === "unclear").length,
      missing: reqs.filter((r) => r.classification === "missing").length,
      openQuestions: openQuestions.length,
      deliverables: dels.length,
      criteria: criteria.length,
      hasBrief: Boolean(brief[0]),
      hasSource: Boolean(sources[0]),
    },
  });
});

const approveSchema = z.object({
  note: z.string().max(600).default(""),
  acknowledge: z.literal(true, {
    message: "You must confirm you have reviewed the open items.",
  }),
});

export const POST = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  rateLimit(`baseline:${user.id}`, 10, 60_000);
  await assertProjectOwnership(id, user.id);
  const body = parse(approveSchema, await req.json());

  const version = await db.transaction(async (tx) => {
    const [project] = await tx.select().from(projects).where(eq(projects.id, id)).limit(1);
    if (!project) throw new ApiError(404, "That project does not exist.");

    const brief = await tx
      .select()
      .from(projectBriefs)
      .where(eq(projectBriefs.projectId, id))
      .orderBy(desc(projectBriefs.version))
      .limit(1);
    if (!brief.length) {
      throw new ApiError(
        400,
        "There is no project brief to approve yet. Run the analysis first.",
      );
    }

    const [reqs, dels, qs, sources] = await Promise.all([
      tx.select().from(requirements).where(eq(requirements.projectId, id)),
      tx.select().from(deliverables).where(eq(deliverables.projectId, id)),
      tx
        .select()
        .from(clarificationQuestions)
        .where(eq(clarificationQuestions.projectId, id)),
      tx
        .select()
        .from(sourceRequests)
        .where(eq(sourceRequests.projectId, id))
        .orderBy(sourceRequests.createdAt)
        .limit(1),
    ]);
    const delIds = dels.map((d) => d.id);
    const criteria = delIds.length
      ? await tx
          .select()
          .from(acceptanceCriteria)
          .where(inArrayCriteria(delIds))
      : [];

    const maxRow = await tx
      .select({ v: sql<number>`coalesce(max(${baselineVersions.version}), 0)` })
      .from(baselineVersions)
      .where(eq(baselineVersions.projectId, id));

    const nextVersion = (maxRow[0]?.v ?? 0) + 1;

    const snapshot = {
      brief: brief[0],
      requirements: reqs,
      deliverables: dels,
      criteria,
      openQuestions: qs.filter((q) => q.status === "open"),
      source: sources[0] ?? null,
      projectName: project.name,
      client: project.client,
    };

    const [created] = await tx
      .insert(baselineVersions)
      .values({
        projectId: id,
        version: nextVersion,
        title: `${project.name} — baseline v${nextVersion}`,
        snapshot,
        note: body.note,
        approvedBy: user.id,
      })
      .returning();

    await tx
      .update(projects)
      .set({ status: "approved", updatedAt: new Date() })
      .where(eq(projects.id, id));

    await tx.insert(activityLogs).values({
      projectId: id,
      userId: user.id,
      action: "baseline.approved",
      detail: { version: nextVersion },
    });

    return created;
  });

  return json({ baseline: version }, 201);
});

function inArrayCriteria(ids: string[]) {
  return inArray(acceptanceCriteria.deliverableId, ids);
}
