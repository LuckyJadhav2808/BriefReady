import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { projectBriefs, projects, activityLogs } from "@/db/schema";
import { parse, route, json, requireUser, assertProjectOwnership } from "@/lib/api";

const entrySchema = z.object({
  id: z.string().min(1).max(60),
  text: z.string().min(1).max(4000),
  source: z.enum(["client", "ai", "user"]),
  requirementId: z.string().uuid().nullable().default(null),
});

const sectionSchema = z.object({
  id: z.string().min(1).max(60),
  key: z.string().min(1).max(60),
  title: z.string().min(1).max(160),
  optional: z.boolean().default(false),
  entries: z.array(entrySchema).max(200),
});

const putSchema = z.object({
  title: z.string().min(1).max(200),
  sections: z.array(sectionSchema).max(30),
});

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  const rows = await db
    .select()
    .from(projectBriefs)
    .where(eq(projectBriefs.projectId, id))
    .orderBy(desc(projectBriefs.version))
    .limit(1);
  return json({ brief: rows[0] ?? null });
});

export const PUT = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  const body = parse(putSchema, await req.json());

  const existing = await db
    .select()
    .from(projectBriefs)
    .where(eq(projectBriefs.projectId, id))
    .orderBy(desc(projectBriefs.version))
    .limit(1);

  if (!existing.length) {
    const [row] = await db
      .insert(projectBriefs)
      .values({
        projectId: id,
        version: 1,
        title: body.title,
        sections: body.sections,
        savedAt: new Date(),
      })
      .returning();
    await db.insert(activityLogs).values({
      projectId: id,
      userId: user.id,
      action: "brief.saved",
      detail: { sections: body.sections.length },
    });
    return json({ brief: row, savedAt: row.savedAt });
  }

  const [row] = await db
    .update(projectBriefs)
    .set({ title: body.title, sections: body.sections, savedAt: new Date() })
    .where(eq(projectBriefs.id, existing[0].id))
    .returning();

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "brief.saved",
    detail: { sections: body.sections.length },
  });

  return json({ brief: row, savedAt: row.savedAt });
});
