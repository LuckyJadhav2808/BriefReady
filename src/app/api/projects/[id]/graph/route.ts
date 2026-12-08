import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  decisionNodes,
  decisionEdges,
  activityLogs,
  requirements,
  clarificationQuestions,
} from "@/db/schema";
import {
  ApiError,
  assertProjectOwnership,
  assertUuid,
  json,
  parse,
  requireUser,
  route,
} from "@/lib/api";
import { CATEGORY_LABEL } from "@/lib/graph";

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  const [nodes, edges, reqs, qs] = await Promise.all([
    db.select().from(decisionNodes).where(eq(decisionNodes.projectId, id)),
    db.select().from(decisionEdges).where(eq(decisionEdges.projectId, id)),
    db
      .select()
      .from(requirements)
      .where(eq(requirements.projectId, id)),
    db
      .select()
      .from(clarificationQuestions)
      .where(eq(clarificationQuestions.projectId, id)),
  ]);

  const reqById = new Map(reqs.map((r) => [r.id, r]));
  const questionByReq = new Map<string, typeof qs[number]>();
  for (const q of qs) {
    if (q.requirementId && !questionByReq.has(q.requirementId)) {
      questionByReq.set(q.requirementId, q);
    }
  }

  // Filter out any stale nodes whose linked requirement was already confirmed or deleted
  const activeNodes = nodes.filter((n) => {
    if (!n.requirementId) return true;
    const req = reqById.get(n.requirementId);
    return Boolean(req && req.classification !== "confirmed");
  });
  const activeNodeIds = new Set(activeNodes.map((n) => n.id));
  const activeEdges = edges.filter(
    (e) => activeNodeIds.has(e.fromId) && activeNodeIds.has(e.toId),
  );

  const nodeOut = activeNodes.map((n) => ({
    ...n,
    categoryLabel:
      CATEGORY_LABEL[
        (reqById.get(n.requirementId ?? "")?.category ?? "general") as string
      ] ?? "general scope",
    requirement: n.requirementId ? reqById.get(n.requirementId) ?? null : null,
    question: n.requirementId ? questionByReq.get(n.requirementId) ?? null : null,
    outDegree: activeEdges.filter((e) => e.fromId === n.id).length,
    inDegree: activeEdges.filter((e) => e.toId === n.id).length,
  }));

  return json({
    nodes: nodeOut,
    edges: activeEdges,
    totalUnresolved: reqs.filter((r) => r.classification !== "confirmed").length,
  });
});

const createEdgeSchema = z.object({
  fromId: z.string().uuid(),
  toId: z.string().uuid(),
  rationale: z.string().max(400).default("Added manually in dependency map."),
});

export const POST = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  const body = parse(createEdgeSchema, await req.json());
  if (body.fromId === body.toId) {
    throw new ApiError(400, "A decision cannot depend on itself.");
  }

  const projectNodes = await db
    .select({ id: decisionNodes.id })
    .from(decisionNodes)
    .where(eq(decisionNodes.projectId, id));
  const nodeIds = new Set(projectNodes.map((n) => n.id));
  if (!nodeIds.has(body.fromId) || !nodeIds.has(body.toId)) {
    throw new ApiError(404, "One or both decision nodes do not exist in this project.");
  }

  const existing = await db
    .select({ id: decisionEdges.id })
    .from(decisionEdges)
    .where(
      and(
        eq(decisionEdges.projectId, id),
        eq(decisionEdges.fromId, body.fromId),
        eq(decisionEdges.toId, body.toId),
      ),
    )
    .limit(1);
  if (existing.length) {
    throw new ApiError(409, "That dependency link already exists.");
  }

  const [edge] = await db
    .insert(decisionEdges)
    .values({
      projectId: id,
      fromId: body.fromId,
      toId: body.toId,
      rationale: body.rationale.trim() || "Added manually in dependency map.",
      origin: "user",
    })
    .returning();

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "graph.edge_created",
    detail: { id: edge.id, fromId: body.fromId, toId: body.toId },
  });

  return json({ edge }, 201);
});

export const DELETE = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  const url = new URL(req.url);
  const edgeId = url.searchParams.get("edgeId") ?? "";
  assertUuid(edgeId, "dependency edge");

  const existing = await db
    .select({ id: decisionEdges.id })
    .from(decisionEdges)
    .where(and(eq(decisionEdges.id, edgeId), eq(decisionEdges.projectId, id)))
    .limit(1);
  if (!existing.length) {
    throw new ApiError(404, "That dependency link does not exist.");
  }

  await db.delete(decisionEdges).where(eq(decisionEdges.id, edgeId));
  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "graph.edge_deleted",
    detail: { id: edgeId },
  });

  return json({ ok: true });
});
