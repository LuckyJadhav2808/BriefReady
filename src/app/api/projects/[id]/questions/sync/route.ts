import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  clarificationQuestions,
  decisionNodes,
  projectBriefs,
  requirements,
} from "@/db/schema";
import { assertProjectOwnership, json, requireUser, route } from "@/lib/api";
import { uid, type BriefSection } from "@/lib/brief";

export const POST = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  const result = await db.transaction(async (tx) => {
    const answered = await tx
      .select()
      .from(clarificationQuestions)
      .where(
        and(
          eq(clarificationQuestions.projectId, id),
          eq(clarificationQuestions.status, "answered"),
        ),
      );

    let syncedRequirements = 0;
    for (const q of answered) {
      if (!q.requirementId) continue;
      const updatedReq = await tx
        .update(requirements)
        .set({
          classification: "confirmed",
          reviewState: "reviewed",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(requirements.id, q.requirementId),
            eq(requirements.projectId, id),
            ne(requirements.classification, "confirmed"),
          ),
        )
        .returning({ id: requirements.id });

      if (updatedReq.length) {
        syncedRequirements++;
        await tx
          .delete(decisionNodes)
          .where(
            and(
              eq(decisionNodes.projectId, id),
              eq(decisionNodes.requirementId, q.requirementId),
            ),
          );
      }
    }

    const briefs = await tx
      .select()
      .from(projectBriefs)
      .where(eq(projectBriefs.projectId, id))
      .orderBy(desc(projectBriefs.version))
      .limit(1);

    let syncedBriefEntries = 0;
    if (briefs.length && answered.length) {
      const current = briefs[0];
      const sections = (current.sections as BriefSection[]).map((s) => ({
        ...s,
        entries: [...s.entries],
      }));

      const existingTexts = new Set(
        sections.flatMap((s) => s.entries.map((e) => e.text.trim().toLowerCase())),
      );

      let targetSection = sections.find((s) => s.key === "confirmed");
      if (!targetSection) {
        targetSection = {
          id: uid("sec"),
          key: "confirmed",
          title: "Confirmed requirements",
          optional: false,
          entries: [],
        };
        sections.push(targetSection);
      }

      for (const q of answered) {
        const answerText = q.answer?.trim();
        if (!answerText) continue;
        const entryText = `[Clarified] ${q.question} → ${answerText}`;
        if (existingTexts.has(entryText.toLowerCase())) continue;

        existingTexts.add(entryText.toLowerCase());
        targetSection.entries.push({
          id: uid("e"),
          text: entryText,
          source: q.answeredOrigin === "client" ? "client" : "user",
          requirementId: q.requirementId ?? null,
        });
        syncedBriefEntries++;
      }

      if (syncedBriefEntries > 0) {
        await tx
          .update(projectBriefs)
          .set({ sections, savedAt: new Date() })
          .where(eq(projectBriefs.id, current.id));
      }
    }

    await tx.insert(activityLogs).values({
      projectId: id,
      userId: user.id,
      action: "questions.synced_to_brief",
      detail: { syncedRequirements, syncedBriefEntries },
    });

    return { syncedRequirements, syncedBriefEntries };
  });

  return json(result);
});
