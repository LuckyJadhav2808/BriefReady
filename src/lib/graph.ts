import type { Requirement, DecisionNode, DecisionEdge } from "@/db/schema";

/**
 * Decision Impact Graph builder.
 *
 * Relationships are never invented. Two kinds of edge exist:
 *  1. Domain-prerequisite — a documented ordering between project
 *     dimensions (e.g. the budget must be settled before a technical
 *     approach can be chosen). Shown as INFERRED.
 *  2. Shared-term — two unresolved decisions literally use the same
 *     vocabulary, so answering one constrains the other. The shared term
 *     is stored in the rationale so it can be audited.
 *
 * Nodes are VERIFIED when the uncertainty is explicitly present in the
 * client's own words, INFERRED when it is a dimension absent from them.
 */

const PREREQ: Partial<Record<string, string[]>> = {
  budget: [],
  deadline: [],
  objective: [],
  platform: [],
  constraint: ["budget"],
  technical: ["platform", "budget"],
  dependency: ["technical"],
  functional: ["technical"],
  feature: ["technical", "functional"],
  responsibility: ["deadline"],
  non_functional: ["technical"],
  deliverable: ["feature", "budget"],
  acceptance: ["deliverable", "responsibility", "non_functional"],
  general: ["objective"],
};

const CATEGORY_LABEL: Record<string, string> = {
  objective: "project objectives",
  deliverable: "deliverables",
  feature: "feature set",
  functional: "functional behaviour",
  non_functional: "quality attributes",
  constraint: "constraints",
  deadline: "timeline",
  budget: "commercial terms",
  responsibility: "responsibilities",
  platform: "target platform",
  technical: "technical approach",
  dependency: "dependencies",
  general: "general scope",
};

const STOP = new Set(
  "the and or but for with this that from into their there will should must have has can you we our your not any all more than when what which where how who".split(
    " ",
  ),
);

function terms(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 4 && !STOP.has(w)),
  );
}

export interface GraphEdgeDraft {
  /** index into the returned node array */
  fromIndex: number;
  toIndex: number;
  rationale: string;
  origin: string;
}

export interface GraphResult {
  nodes: Omit<DecisionNode, "id" | "projectId" | "createdAt">[];
  edges: GraphEdgeDraft[];
}

export function buildGraph(requirements: Requirement[]): GraphResult {
  const unresolved = requirements
    .filter((r) => r.classification !== "confirmed")
    .sort((a, b) => {
      const order = { critical: 0, high: 1, medium: 2, low: 3 } as const;
      return order[a.priority as keyof typeof order] - order[b.priority as keyof typeof order];
    });

  if (!unresolved.length) return { nodes: [], edges: [] };

  const present = new Set(unresolved.map((r) => r.category));

  // --- depth in the prerequisite DAG (cycle-safe) ---
  const depthMemo = new Map<string, number>();
  const depth = (cat: string, seen = new Set<string>()): number => {
    if (depthMemo.has(cat)) return depthMemo.get(cat)!;
    if (seen.has(cat)) return 0;
    seen.add(cat);
    const deps = (PREREQ[cat] ?? []).filter((d) => present.has(d));
    const value = deps.length ? 1 + Math.max(...deps.map((d) => depth(d, new Set(seen)))) : 0;
    depthMemo.set(cat, value);
    return value;
  };

  const nodes: GraphResult["nodes"] = [];
  const byCategory = new Map<string, number[]>();

  unresolved.forEach((r) => {
    const col = depth(r.category);
    const list = byCategory.get(r.category) ?? [];
    const row = list.length;
    list.push(nodes.length);
    byCategory.set(r.category, list);
    nodes.push({
      requirementId: r.id,
      label: r.title,
      detail: r.description,
      kind: r.classification === "missing" ? "impact" : "decision",
      priority: r.priority,
      origin: r.classification === "unclear" ? "verified" : "inferred",
      col,
      row,
    });
  });

  const edges: GraphResult["edges"] = [];
  const seenEdge = new Set<string>();

  const addEdge = (from: number, to: number, rationale: string, origin: string) => {
    const key = `${from}->${to}`;
    if (seenEdge.has(key) || from === to) return;
    seenEdge.add(key);
    edges.push({ fromIndex: from, toIndex: to, rationale, origin });
  };

  // 1. prerequisite edges between categories both present
  unresolved.forEach((r, i) => {
    const deps = (PREREQ[r.category] ?? []).filter((d) => present.has(d) && d !== r.category);
    for (const dep of deps) {
      const candidates = (byCategory.get(dep) ?? []).filter((j) => j !== i);
      if (!candidates.length) continue;
      const from = candidates[0];
      addEdge(
        from,
        i,
        `${CATEGORY_LABEL[dep] ?? dep} must be settled before ${CATEGORY_LABEL[r.category] ?? r.category} can be specified — otherwise the answer would be an assumption.`,
        "inferred",
      );
    }
  });

  // 2. shared-term edges inside the same category (auditable: term stored)
  for (const [, idxs] of byCategory) {
    for (let a = 0; a < idxs.length; a++) {
      for (let b = a + 1; b < idxs.length; b++) {
        const ta = terms(`${unresolved[idxs[a]].title} ${unresolved[idxs[a]].description}`);
        const tb = terms(`${unresolved[idxs[b]].title} ${unresolved[idxs[b]].description}`);
        const shared = [...ta].filter((t) => tb.has(t));
        if (shared.length >= 2) {
          const from = Math.min(idxs[a], idxs[b]);
          const to = Math.max(idxs[a], idxs[b]);
          addEdge(
            from,
            to,
            `Both decisions turn on the same terms: ${shared.slice(0, 3).join(", ")}. Answering one constrains the other.`,
            "inferred",
          );
        }
      }
    }
  }

  return { nodes, edges };
}

export { CATEGORY_LABEL };
