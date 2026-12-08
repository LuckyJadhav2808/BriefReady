import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  clarificationQuestions,
  activityLogs,
  requirements,
} from "@/db/schema";
import {
  parse,
  route,
  json,
  requireUser,
  rateLimit,
  assertProjectOwnership,
  assertRequirementInProject,
} from "@/lib/api";

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  const rows = await db
    .select({
      question: clarificationQuestions,
      requirement: requirements,
    })
    .from(clarificationQuestions)
    .leftJoin(
      requirements,
      eq(clarificationQuestions.requirementId, requirements.id),
    )
    .where(eq(clarificationQuestions.projectId, id))
    .orderBy(clarificationQuestions.position, clarificationQuestions.createdAt);

  return json({
    questions: rows.map((r) => ({ ...r.question, requirement: r.requirement })),
  });
});

const createSchema = z.object({
  question: z.string().min(4).max(400),
  explanation: z.string().max(600).default(""),
  context: z.string().max(600).default(""),
  priority: z.enum(["critical", "high", "medium", "low"]).default("medium"),
  requirementId: z.string().uuid().nullable().default(null),
});

export const POST = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  rateLimit(`q:create:${user.id}`, 60, 60_000);
  await assertProjectOwnership(id, user.id);
  const body = parse(createSchema, await req.json());
  await assertRequirementInProject(id, body.requirementId);

  const pos = await db
    .select({ n: sql<number>`coalesce(max(${clarificationQuestions.position}), -1) + 1` })
    .from(clarificationQuestions)
    .where(eq(clarificationQuestions.projectId, id));

  const [row] = await db
    .insert(clarificationQuestions)
    .values({
      projectId: id,
      question: body.question.trim(),
      explanation: body.explanation,
      context: body.context,
      priority: body.priority,
      requirementId: body.requirementId,
      position: pos[0]?.n ?? 0,
    })
    .returning();

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "question.created",
    detail: { id: row.id },
  });

  return json({ question: row }, 201);
});
