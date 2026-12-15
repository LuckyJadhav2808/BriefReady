import { z } from "zod";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  baselineVersions,
  clarificationQuestions,
  clientChecklistItems,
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

  const [qs, baselines, checklistItems, signoffLogs] = await Promise.all([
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
    db
      .select({
        id: clientChecklistItems.id,
        label: clientChecklistItems.label,
        description: clientChecklistItems.description,
        category: clientChecklistItems.category,
        status: clientChecklistItems.status,
        clientValue: clientChecklistItems.clientValue,
        submittedAt: clientChecklistItems.submittedAt,
        position: clientChecklistItems.position,
      })
      .from(clientChecklistItems)
      .where(eq(clientChecklistItems.projectId, project.id))
      .orderBy(clientChecklistItems.position, clientChecklistItems.createdAt),
    db
      .select({
        detail: activityLogs.detail,
        createdAt: activityLogs.createdAt,
      })
      .from(activityLogs)
      .where(
        and(
          eq(activityLogs.projectId, project.id),
          eq(activityLogs.action, "baseline.client_signed"),
        ),
      )
      .orderBy(desc(activityLogs.createdAt))
      .limit(1),
  ]);

  const sorted = [...qs].sort((a, b) => {
    const d =
      (PRIORITY_ORDER[a.priority as keyof typeof PRIORITY_ORDER] ?? 2) -
      (PRIORITY_ORDER[b.priority as keyof typeof PRIORITY_ORDER] ?? 2);
    if (d !== 0) return d;
    return a.position - b.position;
  });

  const signoffDetail = signoffLogs[0]?.detail as
    | { version?: number; signerName?: string; tradeOffChoice?: string }
    | undefined;

  return json({
    project: {
      name: project.name,
      client: project.client,
      status: project.status,
    },
    questions: sorted,
    checklistItems,
    latestBaseline: baselines[0] ?? null,
    clientSignoff: signoffLogs[0]
      ? {
          version: signoffDetail?.version ?? baselines[0]?.version ?? 1,
          signerName: signoffDetail?.signerName ?? "Client",
          tradeOffChoice: signoffDetail?.tradeOffChoice ?? "standard",
          signedAt: signoffLogs[0].createdAt,
        }
      : null,
  });
});

const submitSchema = z
  .object({
    answers: z
      .array(
        z.object({
          questionId: z.string().uuid(),
          answer: z.string().trim().min(1).max(4000),
        }),
      )
      .max(60)
      .default([]),
    checklistUpdates: z
      .array(
        z.object({
          itemId: z.string().uuid(),
          clientValue: z.string().trim().min(1).max(1000),
        }),
      )
      .max(60)
      .default([]),
    baselineSignoff: z
      .object({
        version: z.number().int().min(1),
        signerName: z.string().trim().min(2).max(120),
        tradeOffChoice: z.enum(["standard", "fast_track", "phased"]).default("standard"),
      })
      .optional(),
  })
  .refine(
    (d) => d.answers.length > 0 || d.checklistUpdates.length > 0 || Boolean(d.baselineSignoff),
    { message: "Provide at least one answer, checklist item, or baseline sign-off." },
  );

export const POST = route(async (req, ctx) => {
  const { token } = await ctx.params;
  rateLimit(`share:submit:${token}`, 30, 60_000);
  const project = await resolveSharedProject(token);
  const body = parse(submitSchema, await req.json());

  let updatedCount = 0;
  let checklistUpdatedCount = 0;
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

    for (const item of body.checklistUpdates) {
      const res = await tx
        .update(clientChecklistItems)
        .set({
          clientValue: item.clientValue,
          status: "submitted",
          submittedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(clientChecklistItems.id, item.itemId),
            eq(clientChecklistItems.projectId, project.id),
          ),
        )
        .returning({ id: clientChecklistItems.id });
      if (res.length) checklistUpdatedCount++;
    }

    if (updatedCount > 0) {
      await tx.insert(activityLogs).values({
        projectId: project.id,
        userId: null,
        action: "question.client_portal_answered",
        detail: { count: updatedCount },
      });
    }

    if (checklistUpdatedCount > 0) {
      await tx.insert(activityLogs).values({
        projectId: project.id,
        userId: null,
        action: "checklist.client_portal_submitted",
        detail: { count: checklistUpdatedCount },
      });
    }

    if (body.baselineSignoff) {
      await tx.insert(activityLogs).values({
        projectId: project.id,
        userId: null,
        action: "baseline.client_signed",
        detail: body.baselineSignoff,
      });
    }
  });

  return json({
    ok: true,
    updatedCount,
    checklistUpdatedCount,
    signedOff: Boolean(body.baselineSignoff),
  });
});
