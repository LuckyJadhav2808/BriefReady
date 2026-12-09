import { randomBytes } from "node:crypto";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, projects } from "@/db/schema";
import {
  assertProjectOwnership,
  json,
  parse,
  requireUser,
  route,
} from "@/lib/api";

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  const [project] = await db
    .select({
      shareToken: projects.shareToken,
      shareEnabled: projects.shareEnabled,
    })
    .from(projects)
    .where(eq(projects.id, id))
    .limit(1);

  return json({
    shareToken: project?.shareToken ?? null,
    shareEnabled: project?.shareEnabled ?? false,
  });
});

const postSchema = z.object({
  rotate: z.boolean().optional().default(false),
});

export const POST = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  const body = parse(postSchema, await req.json().catch(() => ({})));

  const [project] = await db
    .select({ shareToken: projects.shareToken })
    .from(projects)
    .where(eq(projects.id, id))
    .limit(1);

  const token =
    body.rotate || !project?.shareToken
      ? randomBytes(24).toString("base64url")
      : project.shareToken;

  const [updated] = await db
    .update(projects)
    .set({
      shareToken: token,
      shareEnabled: true,
      updatedAt: new Date(),
    })
    .where(eq(projects.id, id))
    .returning();

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: body.rotate ? "project.share_rotated" : "project.share_enabled",
    detail: { shareEnabled: true },
  });

  return json({
    shareToken: updated.shareToken,
    shareEnabled: updated.shareEnabled,
  });
});

export const DELETE = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  await db
    .update(projects)
    .set({ shareEnabled: false, updatedAt: new Date() })
    .where(eq(projects.id, id));

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "project.share_disabled",
    detail: { shareEnabled: false },
  });

  return json({ shareEnabled: false });
});
