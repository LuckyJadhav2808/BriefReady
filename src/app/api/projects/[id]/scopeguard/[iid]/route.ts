import { z } from "zod";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  scopeItems,
  projects,
  activityLogs,
  projectBriefs,
  deliverables,
  clarificationQuestions,
} from "@/db/schema";
import {
  parse,
  route,
  json,
  requireUser,
  ApiError,
  assertProjectOwnership,
  assertUuid,
} from "@/lib/api";

const patchSchema = z
  .object({
    state: z.enum(["pending", "accepted", "rejected", "clarify"]).optional(),
    estimatedHours: z.number().int().min(0).max(2000).nullable().optional(),
    estimatedCost: z.number().int().min(0).max(1_000_000).nullable().optional(),
  })
  .refine(
    (d) =>
      d.state !== undefined ||
      d.estimatedHours !== undefined ||
      d.estimatedCost !== undefined,
    { message: "Provide a state or estimate update." },
  );

export const PATCH = route(async (req, ctx) => {
  const user = await requireUser();
  const { id, iid } = await ctx.params;

  await assertProjectOwnership(id, user.id);
  assertUuid(iid, "scope item");

  const body = parse(patchSchema, await req.json());

  const existing = await db
    .select({ id: scopeItems.id, requestId: scopeItems.requestId })
    .from(scopeItems)
    .where(and(eq(scopeItems.id, iid), eq(scopeItems.projectId, id)))
    .limit(1);
  if (!existing.length) throw new ApiError(404, "That scope item does not exist.");

  const updates: Partial<typeof scopeItems.$inferInsert> = {};
  if (body.state !== undefined) updates.state = body.state;
  if (body.estimatedHours !== undefined) updates.estimatedHours = body.estimatedHours;
  if (body.estimatedCost !== undefined) updates.estimatedCost = body.estimatedCost;

  const [row] = await db
    .update(scopeItems)
    .set(updates)
    .where(eq(scopeItems.id, iid))
    .returning();

  // When flagged for clarification, ensure an open question exists in Open Questions
  if (body.state === "clarify" && row.newText.trim().length >= 4) {
    const qText = `Clarify scope request: ${row.newText.trim()}`.slice(0, 400);
    const existingQs = await db
      .select({ id: clarificationQuestions.id, question: clarificationQuestions.question })
      .from(clarificationQuestions)
      .where(eq(clarificationQuestions.projectId, id));
    const alreadyExists = existingQs.some(
      (q) => q.question.toLowerCase() === qText.toLowerCase(),
    );
    if (!alreadyExists) {
      const pos = await db
        .select({
          n: sql<number>`coalesce(max(${clarificationQuestions.position}), -1) + 1`,
        })
        .from(clarificationQuestions)
        .where(eq(clarificationQuestions.projectId, id));
      await db.insert(clarificationQuestions).values({
        projectId: id,
        requirementId: row.requirementId,
        question: qText,
        explanation: row.explanation.slice(0, 600),
        context: row.evidence.slice(0, 600),
        priority: "high",
        position: pos[0]?.n ?? 0,
      });
    }
  }

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: body.state ? `scopeitem.${body.state}` : "scopeitem.estimated",
    detail: { id: iid, classification: row.classification },
  });

  return json({ item: row });
});

/** Promotes an accepted scope item into a new brief revision for baseline approval. */
export const POST = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id, iid } = await ctx.params;

  await assertProjectOwnership(id, user.id);
  assertUuid(iid, "scope item");

  const updated = await db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(scopeItems)
      .where(and(eq(scopeItems.id, iid), eq(scopeItems.projectId, id)))
      .limit(1);
    if (!existing.length) throw new ApiError(404, "That scope item does not exist.");

    const item = existing[0];
    if (item.state !== "accepted") {
      throw new ApiError(400, "Only accepted changes can be promoted into a revision.");
    }
    if (item.promotedAt || item.promotedBriefVersion != null) {
      throw new ApiError(
        409,
        "This scope item has already been promoted to a brief revision.",
      );
    }

    const briefs = await tx
      .select()
      .from(projectBriefs)
      .where(eq(projectBriefs.projectId, id))
      .orderBy(desc(projectBriefs.version))
      .limit(1);
    if (!briefs.length) throw new ApiError(400, "There is no brief to revise.");

    const current = briefs[0];
    const nextVersion = current.version + 1;
    const sections = current.sections as {
      id: string;
      key: string;
      title: string;
      optional: boolean;
      entries: { id: string; text: string; source: string; requirementId?: string | null }[];
    }[];

    const targetKey =
      item.classification === "new" || item.classification === "modified"
        ? "deliverables"
        : "open_questions";

    const newEntry = {
      id: `e_${Math.random().toString(36).slice(2, 10)}`,
      text: `[ScopeGuard] ${item.newText}`,
      source: "user",
      requirementId: item.requirementId,
    };

    const hasTarget = sections.some((s) => s.key === targetKey);
    const revised = hasTarget
      ? sections.map((s) =>
          s.key === targetKey ? { ...s, entries: [...s.entries, newEntry] } : s,
        )
      : [
          ...sections,
          {
            id: `sec_${Math.random().toString(36).slice(2, 10)}`,
            key: targetKey,
            title: targetKey === "deliverables" ? "Deliverables" : "Open questions",
            optional: false,
            entries: [newEntry],
          },
        ];

    const [created] = await tx
      .insert(projectBriefs)
      .values({
        projectId: id,
        version: nextVersion,
        title: current.title,
        sections: revised,
        savedAt: new Date(),
      })
      .returning();

    let createdDeliverableId = item.deliverableId;
    if (
      (item.classification === "new" ||
        (item.classification === "modified" && !item.deliverableId)) &&
      item.newText.trim().length >= 2
    ) {
      const delPos = await tx
        .select({ n: sql<number>`coalesce(max(${deliverables.position}), -1) + 1` })
        .from(deliverables)
        .where(eq(deliverables.projectId, id));
      const [del] = await tx
        .insert(deliverables)
        .values({
          projectId: id,
          requirementId: item.requirementId,
          title: item.newText.trim().slice(0, 160),
          description: (item.explanation || item.impact || "").slice(0, 1000),
          priority: "high",
          status: "not_started",
          notes: `[ScopeGuard] Promoted into brief v${nextVersion}.`,
          position: delPos[0]?.n ?? 0,
        })
        .returning();
      createdDeliverableId = del.id;
    }

    if (item.classification === "unclear" && item.newText.trim().length >= 4) {
      const qText = `Clarify scope request: ${item.newText.trim()}`.slice(0, 400);
      const qPos = await tx
        .select({
          n: sql<number>`coalesce(max(${clarificationQuestions.position}), -1) + 1`,
        })
        .from(clarificationQuestions)
        .where(eq(clarificationQuestions.projectId, id));
      await tx.insert(clarificationQuestions).values({
        projectId: id,
        requirementId: item.requirementId,
        question: qText,
        explanation: item.explanation.slice(0, 600),
        context: item.evidence.slice(0, 600),
        priority: "high",
        position: qPos[0]?.n ?? 0,
      });
    }

    await tx
      .update(scopeItems)
      .set({
        promotedAt: new Date(),
        promotedBriefVersion: nextVersion,
        deliverableId: createdDeliverableId,
      })
      .where(eq(scopeItems.id, iid));

    await tx
      .update(projects)
      .set({ status: "in_review", updatedAt: new Date() })
      .where(eq(projects.id, id));

    await tx.insert(activityLogs).values({
      projectId: id,
      userId: user.id,
      action: "scopeitem.promoted",
      detail: { id: iid, briefVersion: nextVersion, deliverableId: createdDeliverableId },
    });

    return created;
  });

  return json({ brief: updated }, 201);
});
