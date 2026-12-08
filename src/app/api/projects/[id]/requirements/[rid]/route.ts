import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  requirements,
  projects,
  activityLogs,
  sourceRequests,
  decisionNodes,
} from "@/db/schema";
import { parse, route, json, requireUser, ApiError, assertProjectOwnership, assertUuid } from "@/lib/api";
import { locateSpan } from "@/lib/ai/extract";

const patchSchema = z.object({
  title: z.string().min(2).max(160).optional(),
  description: z.string().max(600).optional(),
  classification: z.enum(["confirmed", "unclear", "missing"]).optional(),
  category: z.string().max(40).optional(),
  sourceSpan: z.string().max(4000).nullable().optional(),
  reviewState: z.enum(["unreviewed", "reviewed"]).optional(),
  priority: z.enum(["critical", "high", "medium", "low"]).optional(),
  position: z.number().int().min(0).max(5000).optional(),
});

export const PATCH = route(async (req, ctx) => {
  const user = await requireUser();
  const { id, rid } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  assertUuid(rid, "requirement");

  const body = parse(patchSchema, await req.json());
  const existing = await db
    .select()
    .from(requirements)
    .where(and(eq(requirements.id, rid), eq(requirements.projectId, id)))
    .limit(1);
  if (!existing.length) throw new ApiError(404, "That requirement does not exist.");

  const patch: Record<string, unknown> = { ...body, updatedAt: new Date() };
  let evidenceVerified: boolean | null = null;

  if (body.sourceSpan !== undefined) {
    if (body.sourceSpan === null) {
      patch.sourceSpan = null;
      patch.sourceStart = null;
      patch.sourceEnd = null;
      evidenceVerified = null;
    } else {
      const sources = await db
        .select()
        .from(sourceRequests)
        .where(eq(sourceRequests.projectId, id))
        .orderBy(sourceRequests.createdAt);
      let hit: { span: string; start: number; end: number } | null = null;
      for (const s of sources) {
        hit = locateSpan(s.content, body.sourceSpan);
        if (hit) break;
      }
      if (!hit) {
        throw new ApiError(
          400,
          "That quotation does not appear in the original client request, so it cannot be used as evidence.",
        );
      }
      patch.sourceSpan = hit.span;
      patch.sourceStart = hit.start;
      patch.sourceEnd = hit.end;
      evidenceVerified = true;
    }
  }

  // Provenance changes only when the substance changes — reviewing a record
  // must not strip its "client said" badge, but rewriting it must.
  const SUBSTANCE = [
    "title",
    "description",
    "classification",
    "category",
    "sourceSpan",
    "priority",
  ] as const;
  if (SUBSTANCE.some((k) => k in body)) {
    patch.origin = "user";
  }

  const [row] = await db
    .update(requirements)
    .set(patch)
    .where(eq(requirements.id, rid))
    .returning();

  // Remove stale blocker node immediately when a requirement is confirmed
  if (row.classification === "confirmed") {
    await db
      .delete(decisionNodes)
      .where(
        and(
          eq(decisionNodes.projectId, id),
          eq(decisionNodes.requirementId, rid),
        ),
      );
  }

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "requirement.updated",
    detail: { id: rid, fields: Object.keys(body) },
  });

  return json({ requirement: row, evidenceVerified });
});

export const DELETE = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id, rid } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  assertUuid(rid, "requirement");

  const existing = await db
    .select({ id: requirements.id })
    .from(requirements)
    .where(and(eq(requirements.id, rid), eq(requirements.projectId, id)))
    .limit(1);
  if (!existing.length) throw new ApiError(404, "That requirement does not exist.");

  await db.delete(requirements).where(eq(requirements.id, rid));
  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "requirement.deleted",
    detail: { id: rid },
  });
  return json({ ok: true });
});
