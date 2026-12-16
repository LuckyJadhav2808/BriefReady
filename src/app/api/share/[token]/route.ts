import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  clarificationQuestions,
  clientChecklistItems,
} from "@/db/schema";
import { ApiError, json, parse, rateLimit, route } from "@/lib/api";
import { loadSharePortalData, resolveSharedProject } from "@/lib/share-portal";

export const GET = route(async (_req, ctx) => {
  const { token } = await ctx.params;
  return json(await loadSharePortalData(token));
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
