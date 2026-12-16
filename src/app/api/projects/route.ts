import { z } from "zod";
import { db } from "@/db";
import {
  projects,
  sourceRequests,
} from "@/db/schema";
import { parse, route, json, requireUser, rateLimit } from "@/lib/api";
import { listProjectsForUser } from "@/lib/projects-list";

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
  const projectRows = await listProjectsForUser(user.id);
  return json({ projects: projectRows });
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
