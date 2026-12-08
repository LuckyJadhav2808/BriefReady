import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { clarificationQuestions, activityLogs } from "@/db/schema";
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

const patchSchema = z.object({
  question: z.string().min(4).max(400).optional(),
  explanation: z.string().max(600).optional(),
  context: z.string().max(600).optional(),
  priority: z.enum(["critical", "high", "medium", "low"]).optional(),
  status: z.enum(["open", "answered", "dismissed"]).optional(),
  answer: z.string().max(4000).nullable().optional(),
  answeredOrigin: z.enum(["client", "user"]).nullable().optional(),
  requirementId: z.string().uuid().nullable().optional(),
  position: z.number().int().min(0).max(5000).optional(),
});

export const PATCH = route(async (req, ctx) => {
  const user = await requireUser();
  const { id, qid } = await ctx.params;

  await assertProjectOwnership(id, user.id);
  assertUuid(qid, "question");

  const body = parse(patchSchema, await req.json());
  await assertRequirementInProject(id, body.requirementId);

  const existing = await db
    .select({ id: clarificationQuestions.id })
    .from(clarificationQuestions)
    .where(
      and(
        eq(clarificationQuestions.id, qid),
        eq(clarificationQuestions.projectId, id),
      ),
    )
    .limit(1);
  if (!existing.length) throw new ApiError(404, "That question does not exist.");

  const [row] = await db
    .update(clarificationQuestions)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(clarificationQuestions.id, qid))
    .returning();

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: `question.${body.status ?? "updated"}`,
    detail: { id: qid },
  });

  return json({ question: row });
});

export const DELETE = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id, qid } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  assertUuid(qid, "question");

  await db
    .delete(clarificationQuestions)
    .where(
      and(
        eq(clarificationQuestions.id, qid),
        eq(clarificationQuestions.projectId, id),
      ),
    );
  return json({ ok: true });
});
