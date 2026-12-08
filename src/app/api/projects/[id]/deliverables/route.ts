import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { deliverables, activityLogs, requirements } from "@/db/schema";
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
      deliverable: deliverables,
      requirement: requirements,
    })
    .from(deliverables)
    .leftJoin(requirements, eq(deliverables.requirementId, requirements.id))
    .where(eq(deliverables.projectId, id))
    .orderBy(deliverables.position, deliverables.createdAt);

  return json({
    deliverables: rows.map((r) => ({ ...r.deliverable, requirement: r.requirement })),
  });
});

const createSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(1000).default(""),
  priority: z.enum(["critical", "high", "medium", "low"]).default("medium"),
  requirementId: z.string().uuid().nullable().default(null),
});

export const POST = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  rateLimit(`del:create:${user.id}`, 60, 60_000);
  await assertProjectOwnership(id, user.id);
  const body = parse(createSchema, await req.json());
  await assertRequirementInProject(id, body.requirementId);

  const pos = await db
    .select({ n: sql<number>`coalesce(max(${deliverables.position}), -1) + 1` })
    .from(deliverables)
    .where(eq(deliverables.projectId, id));

  const [row] = await db
    .insert(deliverables)
    .values({
      projectId: id,
      title: body.title.trim(),
      description: body.description,
      priority: body.priority,
      requirementId: body.requirementId,
      position: pos[0]?.n ?? 0,
    })
    .returning();

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "deliverable.created",
    detail: { id: row.id },
  });

  return json({ deliverable: row }, 201);
});
