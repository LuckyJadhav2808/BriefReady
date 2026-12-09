import { z } from "zod";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  baselineVersions,
  clarificationQuestions,
  projects,
} from "@/db/schema";
import { ApiError, json, parse, rateLimit, route } from "@/lib/api";

const PRIORITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 } as const;

async function resolveSharedProject(token: string) {
  if (!token || token.length < 16 || token.length > 128) {
    throw new ApiError(404, "This clarification link is invalid or has been disabled.");
  }
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      client: projects.client,
      status: projects.status,
      shareEnabled: projects.shareEnabled,
    })
    .from(projects)
    .where(and(eq(projects.shareToken, token), eq(projects.shareEnabled, true)))
    .limit(1);

  if (!rows.length) {
    throw new ApiError(404, "This clarification link is invalid or has been disabled.");
  }
  return rows[0];
}

export const GET = route(async (_req, ctx) => {
  const { token } = await ctx.params;
  const project = await resolveSharedProject(token);

  const [qs, baselines] = await Promise.all([
    db
      .select({
        id: clarificationQuestions.id,
        question: clarificationQuestions.question,
        explanation: clarificationQuestions.explanation,
        priority: clarificationQuestions.priority,
        status: clarificationQuestions.status,
        answer: clarificationQuestions.answer,
        answeredOrigin: clarificationQuestions.answeredOrigin,
        position: clarificationQuestions.position,
      })
      .from(clarificationQuestions)
      .where(
        and(
          eq(clarificationQuestions.projectId, project.id),
          ne(clarificationQuestions.status, "dismissed"),
        ),
      ),
    db
      .select({
        version: baselineVersions.version,
        title: baselineVersions.title,
        approvedAt: baselineVersions.approvedAt,
      })
      .from(baselineVersions)
      .where(eq(baselineVersions.projectId, project.id))
      .orderBy(desc(baselineVersions.version))
      .limit(1),
  ]);

  const sorted = [...qs].sort((a, b) => {
    const d =
      (PRIORITY_ORDER[a.priority as keyof typeof PRIORITY_ORDER] ?? 2) -
      (PRIORITY_ORDER[b.priority as keyof typeof PRIORITY_ORDER] ?? 2);
    if (d !== 0) return d;
    return a.position - b.position;
  });

  return json({
    project: {
      name: project.name,
      client: project.client,
      status: project.status,
    },
    questions: sorted,
    latestBaseline: baselines[0] ?? null,
  });
});

const submitSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        answer: z.string().trim().min(1).max(4000),
      }),
    )
    .min(1)
    .max(60),
});

export const POST = route(async (req, ctx) => {
  const { token } = await ctx.params;
  rateLimit(`share:submit:${token}`, 30, 60_000);
  const project = await resolveSharedProject(token);
  const body = parse(submitSchema, await req.json());

  let updatedCount = 0;
  await db.transaction(async (tx) => {
    for (const item of body.answers) {
      const res = await tx
        .update(clarificationQuestions)
        .set({
          status: "answered",
          answer: item.answer,
          answeredOrigin: "client",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(clarificationQuestions.id, item.questionId),
            eq(clarificationQuestions.projectId, project.id),
          ),
        )
        .returning({ id: clarificationQuestions.id });
      if (res.length) updatedCount++;
    }

    if (updatedCount > 0) {
      await tx.insert(activityLogs).values({
        projectId: project.id,
        userId: null,
        action: "question.client_portal_answered",
        detail: { count: updatedCount },
      });
    }
  });

  return json({ ok: true, updatedCount });
});
