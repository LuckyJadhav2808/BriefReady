import { z } from "zod";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  projects,
  requirements,
  sourceRequests,
  clarificationQuestions,
  deliverables,
} from "@/db/schema";
import { parse, route, json, requireUser, rateLimit } from "@/lib/api";

const createSchema = z.object({
  name: z.string().min(2, "Give the project a name.").max(160),
  client: z.string().max(160).default(""),
  sourceType: z.enum(["message", "transcript"]).default("message"),
  request: z
    .string()
    .min(40, "Paste at least a few sentences of the original request.")
    .max(60_000),
});

export const GET = route(async () => {
  const user = await requireUser();
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      client: projects.client,
      status: projects.status,
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .where(eq(projects.userId, user.id))
    .orderBy(desc(projects.updatedAt));

  const ids = rows.map((r) => r.id);
  const summary: Record<
    string,
    { confirmed: number; unclear: number; missing: number; openQuestions: number; deliverables: number }
  > = {};
  if (ids.length) {
    const reqs = await db
      .select({
        projectId: requirements.projectId,
        classification: requirements.classification,
      })
      .from(requirements)
      .where(inArray(requirements.projectId, ids));
    const qs = await db
      .select({ projectId: clarificationQuestions.projectId, status: clarificationQuestions.status })
      .from(clarificationQuestions)
      .where(inArray(clarificationQuestions.projectId, ids));
    const dels = await db
      .select({ projectId: deliverables.projectId })
      .from(deliverables)
      .where(inArray(deliverables.projectId, ids));

    for (const r of rows) {
      summary[r.id] = { confirmed: 0, unclear: 0, missing: 0, openQuestions: 0, deliverables: 0 };
    }
    for (const r of reqs) {
      const s = summary[r.projectId];
      if (s && r.classification in s) {
        (s as unknown as Record<string, number>)[r.classification]++;
      }
    }
    for (const q of qs) {
      if (q.status === "open" && summary[q.projectId]) summary[q.projectId].openQuestions++;
    }
    for (const d of dels) if (summary[d.projectId]) summary[d.projectId].deliverables++;
  }

  return json({
    projects: rows.map((r) => ({ ...r, counts: summary[r.id] ?? null })),
  });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  rateLimit(`create-project:${user.id}`, 20, 60_000);
  const body = parse(createSchema, await req.json());

  const project = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(projects)
      .values({
        userId: user.id,
        name: body.name.trim(),
        client: body.client.trim(),
        status: "draft",
      })
      .returning();

    await tx.insert(sourceRequests).values({
      projectId: created.id,
      content: body.request,
      label:
        body.sourceType === "transcript"
          ? "Discovery call transcript"
          : "Original client request",
      sourceType: body.sourceType,
    });

    return created;
  });

  return json({ project }, 201);
});
