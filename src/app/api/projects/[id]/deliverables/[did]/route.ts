import { z } from "zod";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  deliverables,
  acceptanceCriteria,
  activityLogs,
} from "@/db/schema";
import {
  parse,
  route,
  json,
  requireUser,
  ApiError,
  assertProjectOwnership,
  assertUuid,
  assertRequirementInProject,
} from "@/lib/api";

const criterionSchema = z.object({
  id: z.string().max(60).optional(),
  text: z.string().min(3).max(400),
  origin: z.enum(["suggested", "confirmed", "user"]).default("user"),
  done: z.boolean().default(false),
});

const patchSchema = z.object({
  title: z.string().min(2).max(160).optional(),
  description: z.string().max(1000).optional(),
  priority: z.enum(["critical", "high", "medium", "low"]).optional(),
  status: z
    .enum(["not_started", "in_progress", "completed", "needs_clarification"])
    .optional(),
  notes: z.string().max(4000).optional(),
  requirementId: z.string().uuid().nullable().optional(),
  position: z.number().int().min(0).max(5000).optional(),
  criteria: z.array(criterionSchema).max(60).optional(),
});

export const PATCH = route(async (req, ctx) => {
  const user = await requireUser();
  const { id, did } = await ctx.params;

  await assertProjectOwnership(id, user.id);
  assertUuid(did, "deliverable");

  const body = parse(patchSchema, await req.json());
  await assertRequirementInProject(id, body.requirementId);

  const existing = await db
    .select({ id: deliverables.id })
    .from(deliverables)
    .where(and(eq(deliverables.id, did), eq(deliverables.projectId, id)))
    .limit(1);
  if (!existing.length) throw new ApiError(404, "That deliverable does not exist.");

  const { criteria, ...rest } = body;
  const { row, allCriteria } = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(deliverables)
      .set({ ...rest, updatedAt: new Date() })
      .where(eq(deliverables.id, did))
      .returning();

    if (criteria) {
      const existingCriteria = await tx
        .select({ id: acceptanceCriteria.id })
        .from(acceptanceCriteria)
        .where(eq(acceptanceCriteria.deliverableId, did));
      const existingIds = new Set(existingCriteria.map((c) => c.id));
      const keep = criteria.filter((c) => c.id && existingIds.has(c.id)).map((c) => c.id!);
      if (keep.length) {
        await tx
          .delete(acceptanceCriteria)
          .where(
            and(
              eq(acceptanceCriteria.deliverableId, did),
              sql`not (${inArray(acceptanceCriteria.id, keep)})`,
            ),
          );
      } else {
        await tx
          .delete(acceptanceCriteria)
          .where(eq(acceptanceCriteria.deliverableId, did));
      }
      for (let i = 0; i < criteria.length; i++) {
        const c = criteria[i];
        if (c.id && existingIds.has(c.id)) {
          await tx
            .update(acceptanceCriteria)
            .set({ text: c.text, origin: c.origin, done: c.done, position: i })
            .where(eq(acceptanceCriteria.id, c.id));
        } else {
          await tx.insert(acceptanceCriteria).values({
            deliverableId: did,
            text: c.text,
            origin: c.origin,
            done: c.done,
            position: i,
          });
        }
      }
    }

    await tx.insert(activityLogs).values({
      projectId: id,
      userId: user.id,
      action: "deliverable.updated",
      detail: { id: did, fields: Object.keys(rest) },
    });

    const list = await tx
      .select()
      .from(acceptanceCriteria)
      .where(eq(acceptanceCriteria.deliverableId, did))
      .orderBy(acceptanceCriteria.position);

    return { row: updated, allCriteria: list };
  });

  return json({ deliverable: row, criteria: allCriteria });
});

export const DELETE = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id, did } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  assertUuid(did, "deliverable");

  const existing = await db
    .select({ id: deliverables.id })
    .from(deliverables)
    .where(and(eq(deliverables.id, did), eq(deliverables.projectId, id)))
    .limit(1);
  if (!existing.length) throw new ApiError(404, "That deliverable does not exist.");

  await db.delete(deliverables).where(eq(deliverables.id, did));
  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "deliverable.deleted",
    detail: { id: did },
  });
  return json({ ok: true });
});
