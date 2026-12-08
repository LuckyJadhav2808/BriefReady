import { z } from "zod";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  scopeRequests,
  scopeItems,
  baselineVersions,
  requirements,
  deliverables,
  acceptanceCriteria,
  activityLogs,
} from "@/db/schema";
import {
  ApiError,
  assertProjectOwnership,
  assertUuid,
  json,
  parse,
  rateLimit,
  requireUser,
  route,
} from "@/lib/api";
import { runScopeComparison, type BaselineSubject } from "@/lib/ai/scope";

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  const requests = await db
    .select()
    .from(scopeRequests)
    .where(eq(scopeRequests.projectId, id))
    .orderBy(desc(scopeRequests.createdAt));

  const items = requests.length
    ? await db
        .select()
        .from(scopeItems)
        .where(inArray(scopeItems.requestId, requests.map((r) => r.id)))
        .orderBy(scopeItems.position, scopeItems.createdAt)
    : [];

  const baseline = await db
    .select()
    .from(baselineVersions)
    .where(eq(baselineVersions.projectId, id))
    .orderBy(desc(baselineVersions.version))
    .limit(1);

  return json({
    requests,
    items,
    hasBaseline: baseline.length > 0,
    baseline: baseline[0] ?? null,
  });
});

const postSchema = z.object({
  content: z.string().min(20, "Paste the new client message first.").max(40_000),
});

export const POST = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  rateLimit(`scope:${user.id}`, 15, 60_000);
  await assertProjectOwnership(id, user.id);
  const body = parse(postSchema, await req.json());

  // Expected application state, not a failure: ScopeGuard needs a baseline.
  const baselineRows = await db
    .select()
    .from(baselineVersions)
    .where(eq(baselineVersions.projectId, id))
    .orderBy(desc(baselineVersions.version))
    .limit(1);

  if (!baselineRows.length) {
    const message =
      "ScopeGuard requires an approved project baseline. Please approve the project brief before comparing new client requests.";
    return json({ error: message, needsBaseline: true, message }, 409);
  }

  const snapshot = baselineRows[0].snapshot as {
    requirements?: typeof requirements.$inferSelect[];
    deliverables?: typeof deliverables.$inferSelect[];
    criteria?: typeof acceptanceCriteria.$inferSelect[];
  };

  // Always compare against the immutable baseline snapshot, never mutated live rows.
  const snapReqs = (snapshot.requirements ?? []).filter(
    (r) => r.classification === "confirmed",
  );
  const snapDels = snapshot.deliverables ?? [];
  const snapCriteria = snapshot.criteria ?? [];

  const criteriaCount = new Map<string, number>();
  for (const c of snapCriteria) {
    criteriaCount.set(c.deliverableId, (criteriaCount.get(c.deliverableId) ?? 0) + 1);
  }

  const subjects: BaselineSubject[] = snapReqs.map((r) => {
    const del = snapDels.find((d) => d.requirementId === r.id);
    return {
      requirementId: r.id,
      title: r.title,
      text: r.description || r.title,
      classification: r.classification,
      deliverableId: del?.id ?? null,
      deliverableTitle: del?.title ?? null,
      criteriaCount: del ? criteriaCount.get(del.id) ?? 0 : 0,
    };
  });

  if (!subjects.length) {
    const message =
      "The approved baseline contains no confirmed requirements to compare against. Review the Evidence Ledger, confirm requirements, then approve a new baseline.";
    return json({ error: message, needsBaseline: true, message }, 409);
  }

  const { items, provider, model } = await runScopeComparison(
    body.content,
    subjects,
  );

  const { request, saved } = await db.transaction(async (tx) => {
    const [reqRow] = await tx
      .insert(scopeRequests)
      .values({
        projectId: id,
        baselineId: baselineRows[0].id,
        content: body.content,
        provider: `${provider}/${model}`,
      })
      .returning();

    if (items.length) {
      await tx.insert(scopeItems).values(
        items.map((it, i) => ({
          requestId: reqRow.id,
          projectId: id,
          classification: it.classification,
          requirementId: it.requirementId,
          deliverableId:
            subjects.find((s) => s.requirementId === it.requirementId)
              ?.deliverableId ?? null,
          originalText: it.originalText,
          newText: it.newText,
          explanation: it.explanation,
          impact: it.impact,
          evidence: it.evidence,
          confidence: it.confidence,
          position: i,
        })),
      );
    }

    await tx.insert(activityLogs).values({
      projectId: id,
      userId: user.id,
      action: "scopeguard.compared",
      detail: { requestId: reqRow.id, items: items.length, provider },
    });

    const savedRows = await tx
      .select()
      .from(scopeItems)
      .where(eq(scopeItems.requestId, reqRow.id))
      .orderBy(scopeItems.position);

    return { request: reqRow, saved: savedRows };
  });

  return json(
    { request, items: saved, provider, model, baselineVersion: baselineRows[0].version },
    201,
  );
});

export const DELETE = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  const url = new URL(req.url);
  const requestId = url.searchParams.get("requestId") ?? "";
  assertUuid(requestId, "scope request");

  const existing = await db
    .select({ id: scopeRequests.id })
    .from(scopeRequests)
    .where(and(eq(scopeRequests.id, requestId), eq(scopeRequests.projectId, id)))
    .limit(1);
  if (!existing.length) {
    throw new ApiError(404, "That comparison run does not exist.");
  }

  await db.delete(scopeRequests).where(eq(scopeRequests.id, requestId));
  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "scopeguard.deleted",
    detail: { requestId },
  });

  return json({ ok: true });
});
