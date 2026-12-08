import { and, eq } from "drizzle-orm";
import { createTextStreamResponse } from "ai";
import { db } from "@/db";
import { projects, projectBriefs, requirements, deliverables } from "@/db/schema";
import { route, requireUser, ApiError, assertUuid, rateLimit } from "@/lib/api";
import { completeJson, pullJson } from "@/lib/ai/provider";

export const POST = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  assertUuid(id, "project");
  rateLimit(`brief-summary:${user.id}`, 10, 60_000);

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, user.id)))
    .limit(1);
  if (!project) throw new ApiError(404, "That project does not exist.");

  const [briefs, reqs, dels] = await Promise.all([
    db.select().from(projectBriefs).where(eq(projectBriefs.projectId, id)).limit(1),
    db.select().from(requirements).where(eq(requirements.projectId, id)),
    db.select().from(deliverables).where(eq(deliverables.projectId, id)),
  ]);

  const confirmed = reqs.filter((r) => r.classification === "confirmed");
  const unclear = reqs.filter((r) => r.classification === "unclear");
  const missing = reqs.filter((r) => r.classification === "missing");

  const system =
    'You are BriefReady\'s executive brief summarizer. Return JSON: {"summary": "<markdown>"} with 3 concise Markdown sections: **Scope Snapshot**, **Open Risks**, and **Next Actions**. Ground every statement strictly in the provided project data.';
  const userPrompt = [
    `Project: ${project.name} (${project.status})`,
    `Brief title: ${briefs[0]?.title ?? "Project Brief"}`,
    `Confirmed requirements (${confirmed.length}): ${confirmed.map((r) => r.title).join("; ") || "None"}`,
    `Unclear requirements (${unclear.length}): ${unclear.map((r) => r.title).join("; ") || "None"}`,
    `Missing items (${missing.length}): ${missing.map((r) => r.title).join("; ") || "None"}`,
    `Deliverables (${dels.length}): ${dels.map((d) => `${d.title} [${d.status}]`).join("; ") || "None"}`,
  ].join("\n");

  let text = `### Scope Snapshot\n- **${confirmed.length}** confirmed requirements and **${dels.length}** deliverables tracked for **${project.name}**.\n\n### Open Risks\n- **${unclear.length}** unclear and **${missing.length}** missing items still need client clarification.\n\n### Next Actions\n- Resolve open clarification questions and lock an immutable baseline.`;

  try {
    const llm = await completeJson(system, userPrompt);
    const parsed = pullJson(llm.text) as { summary?: string };
    if (typeof parsed?.summary === "string" && parsed.summary.trim()) {
      text = parsed.summary.trim();
    }
  } catch {
    // Fallback to deterministic grounded summary above.
  }

  const chunks = text.match(/\S+\s*/g) ?? [text];
  const stream = new ReadableStream<string>({
    async start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
        await new Promise((r) => setTimeout(r, 12));
      }
      controller.close();
    },
  });

  return createTextStreamResponse({ stream });
});
