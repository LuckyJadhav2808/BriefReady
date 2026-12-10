import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, clientChecklistItems } from "@/db/schema";
import {
  ApiError,
  assertProjectOwnership,
  assertUuid,
  json,
  parse,
  requireUser,
  route,
} from "@/lib/api";

const patchSchema = z.object({
  label: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(500).optional(),
  category: z.enum(["asset", "access", "content", "decision"]).optional(),
  status: z.enum(["pending", "submitted", "verified"]).optional(),
  clientValue: z.string().trim().max(1000).optional(),
});

export const PATCH = route(async (req, ctx) => {
  const user = await requireUser();
  const { id, cid } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  assertUuid(cid, "checklist item");

  const body = parse(patchSchema, await req.json());
  const updates: Partial<typeof clientChecklistItems.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (body.label !== undefined) updates.label = body.label;
  if (body.description !== undefined) updates.description = body.description;
  if (body.category !== undefined) updates.category = body.category;
  if (body.status !== undefined) updates.status = body.status;
  if (body.clientValue !== undefined) updates.clientValue = body.clientValue;

  const [updated] = await db
    .update(clientChecklistItems)
    .set(updates)
    .where(
      and(
        eq(clientChecklistItems.id, cid),
        eq(clientChecklistItems.projectId, id),
      ),
    )
    .returning();

  if (!updated) throw new ApiError(404, "Checklist item not found.");

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: `checklist.${updated.status}`,
    detail: { id: cid, label: updated.label },
  });

  return json({ item: updated });
});

export const DELETE = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id, cid } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  assertUuid(cid, "checklist item");

  const [deleted] = await db
    .delete(clientChecklistItems)
    .where(
      and(
        eq(clientChecklistItems.id, cid),
        eq(clientChecklistItems.projectId, id),
      ),
    )
    .returning({ id: clientChecklistItems.id });

  if (!deleted) throw new ApiError(404, "Checklist item not found.");
  return json({ ok: true });
});
