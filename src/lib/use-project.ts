"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import type {
  Project,
  SourceRequest,
  Requirement,
  ClarificationQuestion,
  Deliverable,
  AcceptanceCriterion,
  ProjectBrief,
  BaselineVersion,
  ScopeRequest,
  ScopeItem,
  ClientChecklistItem,
  ActivityLog,
  DecisionNode,
  DecisionEdge,
} from "@/db/schema";

export interface ProjectPayload {
  project: Project;
  sources: SourceRequest[];
  requirements: Requirement[];
  questions: ClarificationQuestion[];
  deliverables: Deliverable[];
  criteria: AcceptanceCriterion[];
  brief: ProjectBrief | null;
  baselines: BaselineVersion[];
  scopeRequests: ScopeRequest[];
  scopeItems: ScopeItem[];
  checklistItems: ClientChecklistItem[];
  runs: unknown[];
  activity: ActivityLog[];
}

export interface GraphPayload {
  nodes: (DecisionNode & {
    categoryLabel: string;
    requirement: Requirement | null;
    question: ClarificationQuestion | null;
    outDegree: number;
    inDegree: number;
  })[];
  edges: DecisionEdge[];
  totalUnresolved: number;
}

/**
 * Fetches and caches project/graph payloads via TanStack Query.
 * Switching between project tabs reuses cached data immediately while
 * `reload()` triggers a silent background refetch without flickering a spinner.
 */
function useRemote<T>(path: string, label: string) {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery<T, Error>({
    queryKey: [path],
    queryFn: () => api<T>(path),
  });

  const reload = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: [path] });
  }, [queryClient, path]);

  return {
    data: data ?? null,
    loading: isLoading && !data,
    error: error ? error.message || `Could not load ${label}.` : null,
    reload,
  };
}

export function useProject(id: string) {
  return useRemote<ProjectPayload>(`/api/projects/${id}`, "the project");
}

export function useGraph(id: string) {
  return useRemote<GraphPayload>(`/api/projects/${id}/graph`, "the graph");
}

/** Groups acceptance criteria by deliverable id. */
export function criteriaByDeliverable(criteria: AcceptanceCriterion[]) {
  const map = new Map<string, AcceptanceCriterion[]>();
  for (const c of criteria) {
    const list = map.get(c.deliverableId) ?? [];
    list.push(c);
    map.set(c.deliverableId, list);
  }
  return map;
}
