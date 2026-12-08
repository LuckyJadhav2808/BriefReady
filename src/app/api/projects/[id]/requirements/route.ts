import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { requirements, activityLogs, sourceRequests } from "@/db/schema";
import { parse, route, json, requireUser, rateLimit, assertProjectOwnership } from "@/lib/api";
import { locateSpan } from "@/lib/ai/extract";

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  const rows = await db
    .select()
    .from(requirements)
    .where(eq(requirements.projectId, id))
    .orderBy(requirements.position, requirements.createdAt);
  const sources = await db
    .select()
    .from(sourceRequests)
    .where(eq(sourceRequests.projectId, id))
    .orderBy(sourceRequests.createdAt);
  return json({ requirements: rows, sources });
});

const createSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(600).default(""),
  classification: z.enum(["confirmed", "unclear", "missing"]).default("unclear"),
  category: z.string().max(40).default("general"),
  sourceSpan: z.string().max(4000).nullable().default(null),
  priority: z.enum(["critical", "high", "medium", "low"]).default("medium"),
});

export const POST = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  rateLimit(`req:create:${user.id}`, 60, 60_000);
  await assertProjectOwnership(id, user.id);
  const body = parse(createSchema, await req.json());

  // A user-created requirement may cite evidence only if it really exists.
  let span: string | null = null;
  let start: number | null = null;
  let end: number | null = null;
  if (body.sourceSpan) {
    const sources = await db
      .select()
      .from(sourceRequests)
      .where(eq(sourceRequests.projectId, id))
      .orderBy(sourceRequests.createdAt);
    let hit: { span: string; start: number; end: number } | null = null;
    for (const s of sources) {
      hit = locateSpan(s.content, body.sourceSpan);
      if (hit) break;
    }
    if (hit) {
      span = hit.span;
      start = hit.start;
      end = hit.end;
    }
  }

  const pos = await db
    .select({ n: sql<number>`coalesce(max(${requirements.position}), -1) + 1` })
    .from(requirements)
    .where(eq(requirements.projectId, id));

  const [row] = await db
    .insert(requirements)
    .values({
      projectId: id,
      title: body.title.trim(),
      description: body.description.trim(),
      classification: body.classification,
      category: body.category,
      sourceSpan: span,
      sourceStart: start,
      sourceEnd: end,
      origin: "user",
      reviewState: "reviewed",
      priority: body.priority,
      position: pos[0]?.n ?? 0,
    })
    .returning();

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "requirement.created",
    detail: { id: row.id, title: row.title },
  });

  return json({ requirement: row, evidenceVerified: Boolean(span) }, 201);
});
