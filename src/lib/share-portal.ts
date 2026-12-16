import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  baselineVersions,
  clarificationQuestions,
  clientChecklistItems,
  projects,
} from "@/db/schema";
import { ApiError } from "@/lib/api";

const PRIORITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 } as const;

export interface SharePortalPayload {
  project: {
    name: string;
    client: string;
    status: string;
  };
  questions: Array<{
    id: string;
    question: string;
    explanation: string;
    priority: string;
    status: string;
    answer: string | null;
    answeredOrigin: string | null;
  }>;
  checklistItems: Array<{
    id: string;
    label: string;
    description: string;
    category: string;
    status: string;
    clientValue: string;
  }>;
  latestBaseline: {
    version: number;
    title: string;
    approvedAt: string;
  } | null;
  clientSignoff: {
    version: number;
    signerName: string;
    tradeOffChoice: "standard" | "fast_track" | "phased";
    signedAt: string;
  } | null;
}

export async function resolveSharedProject(token: string) {
  if (!token || token.length < 16 || token.length > 128) {
    throw new ApiError(404, "This clarification link is invalid or has been disabled.");
  }
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      client: projects.client,
      status: projects.status,
      shareEnabled: projects.shareEnabled,
    })
    .from(projects)
    .where(and(eq(projects.shareToken, token), eq(projects.shareEnabled, true)))
    .limit(1);

  if (!rows.length) {
    throw new ApiError(404, "This clarification link is invalid or has been disabled.");
  }
  return rows[0];
}

export async function loadSharePortalData(token: string): Promise<SharePortalPayload> {
  const project = await resolveSharedProject(token);

  const [qs, baselines, checklistItems, signoffLogs] = await Promise.all([
    db
      .select({
        id: clarificationQuestions.id,
        question: clarificationQuestions.question,
        explanation: clarificationQuestions.explanation,
        priority: clarificationQuestions.priority,
        status: clarificationQuestions.status,
        answer: clarificationQuestions.answer,
        answeredOrigin: clarificationQuestions.answeredOrigin,
        position: clarificationQuestions.position,
      })
      .from(clarificationQuestions)
      .where(
        and(
          eq(clarificationQuestions.projectId, project.id),
          ne(clarificationQuestions.status, "dismissed"),
        ),
      ),
    db
      .select({
        version: baselineVersions.version,
        title: baselineVersions.title,
        approvedAt: baselineVersions.approvedAt,
      })
      .from(baselineVersions)
      .where(eq(baselineVersions.projectId, project.id))
      .orderBy(desc(baselineVersions.version))
      .limit(1),
    db
      .select({
        id: clientChecklistItems.id,
        label: clientChecklistItems.label,
        description: clientChecklistItems.description,
        category: clientChecklistItems.category,
        status: clientChecklistItems.status,
        clientValue: clientChecklistItems.clientValue,
      })
      .from(clientChecklistItems)
      .where(eq(clientChecklistItems.projectId, project.id))
      .orderBy(clientChecklistItems.position, clientChecklistItems.createdAt),
    db
      .select({
        detail: activityLogs.detail,
        createdAt: activityLogs.createdAt,
      })
      .from(activityLogs)
      .where(
        and(
          eq(activityLogs.projectId, project.id),
          eq(activityLogs.action, "baseline.client_signed"),
        ),
      )
      .orderBy(desc(activityLogs.createdAt))
      .limit(1),
  ]);

  const sorted = [...qs].sort((a, b) => {
    const d =
      (PRIORITY_ORDER[a.priority as keyof typeof PRIORITY_ORDER] ?? 2) -
      (PRIORITY_ORDER[b.priority as keyof typeof PRIORITY_ORDER] ?? 2);
    if (d !== 0) return d;
    return a.position - b.position;
  });

  const signoffDetail = signoffLogs[0]?.detail as
    | { version?: number; signerName?: string; tradeOffChoice?: string }
    | undefined;
  const tradeOff = signoffDetail?.tradeOffChoice;

  return {
    project: {
      name: project.name,
      client: project.client,
      status: project.status,
    },
    questions: sorted.map(({ position: _pos, ...q }) => q),
    checklistItems,
    latestBaseline: baselines[0]
      ? {
          version: baselines[0].version,
          title: baselines[0].title,
          approvedAt: baselines[0].approvedAt.toISOString(),
        }
      : null,
    clientSignoff: signoffLogs[0]
      ? {
          version: signoffDetail?.version ?? baselines[0]?.version ?? 1,
          signerName: signoffDetail?.signerName ?? "Client",
          tradeOffChoice:
            tradeOff === "fast_track" || tradeOff === "phased" ? tradeOff : "standard",
          signedAt: signoffLogs[0].createdAt.toISOString(),
        }
      : null,
  };
}
