import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { parse, route, json, requireUser, ApiError, assertUuid } from "@/lib/api";
import { loadProjectBundle } from "@/lib/project-loader";

async function loadProject(projectId: string, userId: string) {
  assertUuid(projectId, "project");
  const rows = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);
  if (!rows.length) throw new ApiError(404, "That project does not exist.");
  return rows[0];
}

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  assertUuid(id, "project");
  const bundle = await loadProjectBundle(id, user.id);
  if (!bundle) throw new ApiError(404, "That project does not exist.");
  return json(bundle);
});

export const PATCH = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await loadProject(id, user.id);
  const body = parse(
    z.object({
      name: z.string().min(2).max(160).optional(),
      client: z.string().max(160).optional(),
      status: z.enum(["draft", "in_review", "approved"]).optional(),
    }),
    await req.json(),
  );
  const [updated] = await db
    .update(projects)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(projects.id, id))
    .returning();
  return json({ project: updated });
});

export const DELETE = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await loadProject(id, user.id);
  await db.delete(projects).where(eq(projects.id, id));
  return json({ ok: true });
});
