import { z } from "zod";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  requirements,
  clarificationQuestions,
  deliverables,
  acceptanceCriteria,
  projectBriefs,
  decisionNodes,
  decisionEdges,
  analysisRuns,
  activityLogs,
  sourceRequests,
  projects,
} from "@/db/schema";
import { parse, route, json, requireUser, ApiError, rateLimit, assertUuid } from "@/lib/api";
import { runAnalysis, type SourceType } from "@/lib/ai/extract";
import { buildGraph } from "@/lib/graph";
import { uid, type BriefSection } from "@/lib/brief";

const schema = z.object({
  request: z.string().min(40).max(60_000).optional(),
  label: z.string().max(120).optional(),
  sourceType: z.enum(["message", "transcript"]).optional(),
});

export const POST = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  assertUuid(id, "project");
  rateLimit(`analyze:${user.id}`, 12, 60_000);

  const owned = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, user.id)))
    .limit(1);
  if (!owned.length) throw new ApiError(404, "That project does not exist.");

  const body = parse(schema, await req.json().catch(() => ({})));

  // Resolve which immutable source this run reads from.
  const existingSources = await db
    .select()
    .from(sourceRequests)
    .where(eq(sourceRequests.projectId, id))
    .orderBy(sourceRequests.createdAt);

  let source = existingSources[0];
  if (body.request) {
    const resolvedType = body.sourceType ?? "message";
    const [added] = await db
      .insert(sourceRequests)
      .values({
        projectId: id,
        content: body.request,
        label:
          body.label ??
          (resolvedType === "transcript"
            ? `Call transcript ${existingSources.length + 1}`
            : `Additional client message ${existingSources.length + 1}`),
        sourceType: resolvedType,
      })
      .returning();
    source = added;
  }
  if (!source) throw new ApiError(400, "This project has no client request to analyse.");

  const started = Date.now();
  const { output, meta } = await runAnalysis(source.content, {
    sourceType: (source.sourceType as SourceType) || "message",
  });

  const result = await db.transaction(async (tx) => {
    // Preserve anything a human created or reviewed.
    const beforeDelete = await tx
      .select({
        id: requirements.id,
        origin: requirements.origin,
        reviewState: requirements.reviewState,
        sourceSpan: requirements.sourceSpan,
      })
      .from(requirements)
      .where(eq(requirements.projectId, id));

    const keepSpans = new Set(
      beforeDelete
        .filter(
          (r) =>
            !(r.origin !== "user" && r.reviewState !== "reviewed") && r.sourceSpan,
        )
        .map((r) => r.sourceSpan as string),
    );

    await tx
      .delete(requirements)
      .where(
        and(
          eq(requirements.projectId, id),
          ne(requirements.origin, "user"),
          ne(requirements.reviewState, "reviewed"),
        ),
      );
    await tx
      .delete(clarificationQuestions)
      .where(
        and(
          eq(clarificationQuestions.projectId, id),
          eq(clarificationQuestions.status, "open"),
          sql`${clarificationQuestions.answer} is null`,
        ),
      );

    const existingReqCount = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(requirements)
      .where(eq(requirements.projectId, id));

    const offset = existingReqCount[0]?.n ?? 0;
    const toInsert = output.requirements
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => !(r.sourceSpan && keepSpans.has(r.sourceSpan)));

    const inserted = toInsert.length
      ? await tx
          .insert(requirements)
          .values(
            toInsert.map(({ r, i }) => ({
              projectId: id,
              sourceId: source.id,
              title: r.title,
              description: r.description,
              classification: r.classification,
              category: r.category,
              sourceSpan: r.sourceSpan,
              sourceStart: r.sourceStart,
              sourceEnd: r.sourceEnd,
              origin:
                r.classification === "confirmed" && r.sourceSpan ? "client" : "ai",
              priority: r.priority,
              position: offset + i,
            })),
          )
          .returning({ id: requirements.id })
      : [];

    const indexToId = new Map<number, string>();
    inserted.forEach((row, k) => indexToId.set(toInsert[k].i, row.id));

    const questionValues = output.questions
      .filter((q) => q.requirementIndex == null || indexToId.has(q.requirementIndex))
      .map((q, i) => ({
        projectId: id,
        requirementId:
          q.requirementIndex != null ? indexToId.get(q.requirementIndex) ?? null : null,
        question: q.question,
        explanation: q.explanation,
        context: q.context,
        priority: q.priority,
        position: i,
      }));
    if (questionValues.length) {
      await tx.insert(clarificationQuestions).values(questionValues);
    }

    // Deliverables: only seed when the project has none yet.
    const delCount = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(deliverables)
      .where(eq(deliverables.projectId, id));

    if ((delCount[0]?.n ?? 0) === 0 && output.deliverables.length) {
      for (let i = 0; i < output.deliverables.length; i++) {
        const d = output.deliverables[i];
        const [row] = await tx
          .insert(deliverables)
          .values({
            projectId: id,
            title: d.title,
            description: d.description,
            priority: d.priority,
            requirementId:
              d.requirementIndex != null
                ? indexToId.get(d.requirementIndex) ?? null
                : null,
            position: i,
          })
          .returning({ id: deliverables.id });
        if (d.criteria.length) {
          await tx.insert(acceptanceCriteria).values(
            d.criteria.map((text, j) => ({
              deliverableId: row.id,
              text,
              origin: "suggested",
              position: j,
            })),
          );
        }
      }
    }

    // Brief: rebuild machine sections on the latest version, keep anything the user wrote.
    const briefRows = await tx
      .select()
      .from(projectBriefs)
      .where(eq(projectBriefs.projectId, id))
      .orderBy(desc(projectBriefs.version))
      .limit(1);

    const fresh: BriefSection[] = output.sections.map((s) => ({
      id: uid("sec"),
      key: s.key,
      title: s.title,
      optional: s.optional,
      entries: s.entries.map((e) => ({
        id: uid("e"),
        text: e.text,
        source: e.source,
        requirementId:
          e.requirementIndex != null
            ? indexToId.get(e.requirementIndex) ?? null
            : null,
      })),
    }));

    if (!briefRows.length) {
      await tx.insert(projectBriefs).values({
        projectId: id,
        version: 1,
        title: `${owned[0].name} — Project Brief`,
        sections: fresh,
      });
    } else {
      const prev = briefRows[0].sections as BriefSection[];
      const merged = fresh.map((sec) => {
        const old = prev.find((p) => p.key === sec.key);
        if (!old) return sec;
        const userEntries = old.entries.filter((e) => e.source === "user");
        return { ...sec, entries: [...sec.entries, ...userEntries] };
      });
      const keptExtras = prev.filter((p) => !fresh.some((f) => f.key === p.key));
      await tx
        .update(projectBriefs)
        .set({
          sections: [...merged, ...keptExtras],
          savedAt: new Date(),
        })
        .where(eq(projectBriefs.id, briefRows[0].id));
    }

    // Decision Impact Graph: rebuilt from unresolved requirements.
    const allReqs = await tx
      .select()
      .from(requirements)
      .where(eq(requirements.projectId, id));
    const graph = buildGraph(allReqs);

    await tx.delete(decisionEdges).where(eq(decisionEdges.projectId, id));
    await tx.delete(decisionNodes).where(eq(decisionNodes.projectId, id));

    const nodeIds = graph.nodes.length
      ? (
          await tx
            .insert(decisionNodes)
            .values(graph.nodes.map((n) => ({ projectId: id, ...n })))
            .returning({ id: decisionNodes.id })
        ).map((r) => r.id)
      : [];

    const edgeValues = graph.edges
      .filter((e) => nodeIds[e.fromIndex] && nodeIds[e.toIndex])
      .map((e) => ({
        projectId: id,
        fromId: nodeIds[e.fromIndex],
        toId: nodeIds[e.toIndex],
        rationale: e.rationale,
        origin: e.origin,
      }));
    if (edgeValues.length) await tx.insert(decisionEdges).values(edgeValues);

    const counts = output.requirements.reduce(
      (acc, r) => ({ ...acc, [r.classification]: (acc[r.classification] ?? 0) + 1 }),
      {} as Record<string, number>,
    );

    await tx.insert(analysisRuns).values({
      projectId: id,
      sourceId: source.id,
      provider: meta.provider,
      model: meta.model,
      status: "completed",
      durationMs: Date.now() - started,
      counts,
    });

    await tx.insert(activityLogs).values({
      projectId: id,
      userId: user.id,
      action: "analysis.completed",
      detail: { provider: meta.provider, fallback: meta.fallback, counts },
    });

    await tx
      .update(projects)
      .set({ updatedAt: new Date() })
      .where(eq(projects.id, id));

    return { counts, nodes: nodeIds.length, edges: edgeValues.length };
  });

  return json({
    ok: true,
    provider: meta.provider,
    model: meta.model,
    fallback: meta.fallback,
    counts: result.counts,
    nodes: result.nodes,
    edges: result.edges,
    durationMs: Date.now() - started,
  });
});
