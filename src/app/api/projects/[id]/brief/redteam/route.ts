import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  activityLogs,
  clarificationQuestions,
  deliverables,
  projectBriefs,
  projects,
  requirements,
} from "@/db/schema";
import { ApiError, assertUuid, rateLimit, requireUser, route } from "@/lib/api";
import { completeJson, pullJson } from "@/lib/ai/provider";
import type { BriefSection } from "@/lib/brief";

const findingSchema = z.object({
  id: z.string(),
  severity: z.enum(["critical", "high", "medium"]),
  category: z.enum([
    "ambiguity",
    "unpriced_work",
    "missing_boundary",
    "timeline_risk",
  ]),
  clause: z.string(),
  attack: z.string(),
  fixSuggestion: z.string(),
});

const responseSchema = z.object({
  riskLevel: z.enum(["high", "moderate", "low"]),
  findings: z.array(findingSchema).min(1).max(6),
});

export type RedTeamFinding = z.infer<typeof findingSchema>;

export const POST = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  assertUuid(id, "project");
  rateLimit(`brief-redteam:${user.id}`, 10, 60_000);

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, user.id)))
    .limit(1);
  if (!project) throw new ApiError(404, "That project does not exist.");

  const [briefs, reqs, dels, qs] = await Promise.all([
    db.select().from(projectBriefs).where(eq(projectBriefs.projectId, id)).limit(1),
    db.select().from(requirements).where(eq(requirements.projectId, id)),
    db.select().from(deliverables).where(eq(deliverables.projectId, id)),
    db
      .select()
      .from(clarificationQuestions)
      .where(eq(clarificationQuestions.projectId, id)),
  ]);

  const brief = briefs[0];
  const sections = (brief?.sections ?? []) as BriefSection[];
  const unclear = reqs.filter((r) => r.classification === "unclear");
  const missing = reqs.filter((r) => r.classification === "missing");
  const openQs = qs.filter((q) => q.status === "open");

  const system = `You are an adversarial senior contract reviewer and tough client-side PM stress-testing a freelancer's Project Brief BEFORE baseline lock.
Find 3 to 5 concrete loopholes, vague commitments, unpriced edge cases, or missing boundaries that could cause scope creep or disputes later.
Return strict JSON:
{
  "riskLevel": "high" | "moderate" | "low",
  "findings": [
    {
      "id": "rt-1",
      "severity": "critical" | "high" | "medium",
      "category": "ambiguity" | "unpriced_work" | "missing_boundary" | "timeline_risk",
      "clause": "Short quote or summary of what is currently in/missing from the brief",
      "attack": "1-2 sentences on how a client could exploit or misinterpret this",
      "fixSuggestion": "Exact 1-sentence boundary or clause to add to the brief"
    }
  ]
}`;

  const briefDigest = sections
    .map(
      (s) =>
        `## ${s.title}\n${s.entries.map((e) => `- [${e.source}] ${e.text}`).join("\n") || "(empty)"}`,
    )
    .join("\n\n");

  const userPrompt = [
    `Project: ${project.name}`,
    `Unclear requirements (${unclear.length}): ${unclear.map((r) => r.title).join("; ") || "None"}`,
    `Missing requirements (${missing.length}): ${missing.map((r) => r.title).join("; ") || "None"}`,
    `Open questions (${openQs.length}): ${openQs.map((q) => q.question).join("; ") || "None"}`,
    `Deliverables (${dels.length}): ${dels.map((d) => d.title).join("; ") || "None"}`,
    `\nBrief content:\n${briefDigest.slice(0, 6000)}`,
  ].join("\n");

  let result: z.infer<typeof responseSchema> | null = null;

  try {
    const llm = await completeJson(system, userPrompt);
    const parsed = responseSchema.safeParse(pullJson(llm.text));
    if (parsed.success) {
      result = parsed.data;
    }
  } catch {
    // Fall back to deterministic grounded findings below.
  }

  if (!result) {
    const fallback: RedTeamFinding[] = [];
    if (unclear.length > 0) {
      fallback.push({
        id: "rt-unclear",
        severity: "critical",
        category: "ambiguity",
        clause: `${unclear.length} unclear requirement(s): ${unclear
          .slice(0, 2)
          .map((r) => r.title)
          .join(", ")}`,
        attack:
          "Client can interpret ambiguous wording as including full custom workflows or extra integrations at no extra cost.",
        fixSuggestion: `Explicitly define the exact scope and limits for: ${unclear[0].title}.`,
      });
    }
    if (missing.length > 0) {
      fallback.push({
        id: "rt-missing",
        severity: "high",
        category: "missing_boundary",
        clause: `${missing.length} missing requirement(s), including "${missing[0].title}"`,
        attack:
          "Unstated prerequisites (e.g., budget, hosting, or third-party credentials) often stall delivery while the client expects the original launch date.",
        fixSuggestion: `Client must confirm and provide "${missing[0].title}" prior to kickoff; otherwise timeline shifts day-for-day.`,
      });
    }
    fallback.push({
      id: "rt-revisions",
      severity: "medium",
      category: "unpriced_work",
      clause: "Revision rounds and post-launch support boundaries",
      attack:
        "Without a stated revision cap, clients frequently treat ongoing tweaks and new feature ideas as included bug fixes.",
      fixSuggestion:
        "Scope includes up to 2 rounds of consolidated design/copy revisions; additional changes require a written change order.",
    });

    result = {
      riskLevel:
        unclear.length + missing.length >= 4
          ? "high"
          : unclear.length + missing.length >= 1
            ? "moderate"
            : "low",
      findings: fallback,
    };
  }

  await db.insert(activityLogs).values({
    projectId: id,
    userId: user.id,
    action: "brief.red_team",
    detail: { riskLevel: result.riskLevel, count: result.findings.length },
  });

  return Response.json(result);
});
