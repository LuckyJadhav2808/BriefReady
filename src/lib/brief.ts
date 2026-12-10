import type {
  AcceptanceCriterion,
  ClarificationQuestion,
  Deliverable,
  Requirement,
} from "@/db/schema";

export interface BriefEntry {
  id: string;
  text: string;
  source: "client" | "ai" | "user";
  requirementId?: string | null;
}
export interface BriefSection {
  id: string;
  key: string;
  title: string;
  optional: boolean;
  entries: BriefEntry[];
}

export const SOURCE_META: Record<
  BriefEntry["source"],
  { label: string; className: string }
> = {
  client: { label: "Client said", className: "bg-teal-soft text-teal" },
  ai: { label: "AI suggestion", className: "bg-lavender-soft text-lavender" },
  user: { label: "Your note", className: "bg-amber-soft text-amber" },
};

export function uid(prefix = "x"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

const EMPTY: { key: string; title: string; optional: boolean }[] = [
  { key: "overview", title: "Project overview", optional: false },
  { key: "objectives", title: "Project objectives", optional: false },
  { key: "confirmed", title: "Confirmed requirements", optional: false },
  { key: "unclear", title: "Unclear requirements", optional: false },
  { key: "missing", title: "Missing information", optional: false },
  { key: "deliverables", title: "Deliverables", optional: false },
  { key: "functional", title: "Functional requirements", optional: false },
  { key: "nonfunctional", title: "Non-functional requirements", optional: false },
  { key: "constraints", title: "Constraints", optional: false },
  { key: "timeline", title: "Timeline and milestones", optional: false },
  { key: "responsibilities", title: "Responsibilities", optional: false },
  { key: "acceptance", title: "Acceptance criteria", optional: false },
  { key: "open_questions", title: "Open questions", optional: false },
  { key: "assumptions", title: "Assumptions and exclusions", optional: true },
];

export function emptySections(): BriefSection[] {
  return EMPTY.map((s) => ({ ...s, id: uid("sec"), entries: [] }));
}

const MAP: Record<string, string[]> = {
  overview: ["objective"],
  objectives: ["objective"],
  confirmed: ["*"],
  unclear: [],
  missing: [],
  deliverables: ["deliverable"],
  functional: ["functional", "feature"],
  nonfunctional: ["non_functional"],
  constraints: ["constraint"],
  timeline: ["deadline"],
  responsibilities: ["responsibility"],
  acceptance: [],
  open_questions: [],
  assumptions: [],
};

/** Build brief sections straight from a fresh analysis. */
export function sectionsFromAnalysis(
  requirements: Requirement[],
  questions: ClarificationQuestion[],
): BriefSection[] {
  return emptySections().map((sec) => {
    if (sec.key === "unclear") {
      return {
        ...sec,
        entries: requirements
          .filter((r) => r.classification === "unclear")
          .map((r) => entry(r, "ai")),
      };
    }
    if (sec.key === "missing") {
      return {
        ...sec,
        entries: requirements
          .filter((r) => r.classification === "missing")
          .map((r) => entry(r, "ai")),
      };
    }
    if (sec.key === "confirmed") {
      return {
        ...sec,
        entries: requirements
          .filter((r) => r.classification === "confirmed")
          .map((r) => entry(r, "client")),
      };
    }
    if (sec.key === "open_questions") {
      return {
        ...sec,
        entries: questions
          .filter((q) => q.status === "open")
          .map((q) => ({
            id: uid("e"),
            text: q.question,
            source: "ai" as const,
            requirementId: q.requirementId,
          })),
      };
    }
    if (sec.key === "acceptance") {
      return {
        ...sec,
        entries: [
          {
            id: uid("e"),
            text: "Every confirmed requirement is demonstrated and signed off before the baseline is treated as met.",
            source: "ai" as const,
            requirementId: null,
          },
        ],
      };
    }
    const cats = MAP[sec.key] ?? [];
    return {
      ...sec,
      entries: requirements
        .filter((r) =>
          cats.includes("*")
            ? r.classification === "confirmed" && r.category === "general"
            : cats.includes(r.category),
        )
        .map((r) => entry(r, "client")),
    };
  });
}

function entry(r: Requirement, source: BriefEntry["source"]): BriefEntry {
  return {
    id: uid("e"),
    text: r.description || r.title,
    source: r.origin === "user" ? "user" : source,
    requirementId: r.id,
  };
}

/* ---------------- export ---------------- */

export function toMarkdown(input: {
  title: string;
  version: number;
  status: string;
  sections: BriefSection[];
  projectName: string;
  client?: string;
  deliverables?: Deliverable[];
  criteria?: AcceptanceCriterion[];
}): string {
  const lines: string[] = [];
  lines.push(`# ${input.title}`);
  lines.push("");
  lines.push(`**Project:** ${input.projectName}  `);
  if (input.client?.trim()) {
    lines.push(`**Client:** ${input.client.trim()}  `);
  }
  lines.push(`**Version:** ${input.version}  `);
  lines.push(`**Status:** ${input.status}  `);
  lines.push(`**Exported:** ${new Date().toISOString().slice(0, 10)}`);
  lines.push("");
  lines.push("---");
  lines.push("");
  for (const sec of input.sections) {
    lines.push(`## ${sec.title}`);
    lines.push("");
    if (!sec.entries.length) {
      lines.push("_No entries yet._");
      lines.push("");
      continue;
    }
    for (const e of sec.entries) {
      lines.push(`- ${e.text}`);
    }
    lines.push("");
  }
  if (input.deliverables?.length) {
    lines.push("## Deliverables & Acceptance Criteria");
    lines.push("");
    const critByDel = new Map<string, AcceptanceCriterion[]>();
    for (const c of input.criteria ?? []) {
      const list = critByDel.get(c.deliverableId) ?? [];
      list.push(c);
      critByDel.set(c.deliverableId, list);
    }
    for (const d of input.deliverables) {
      lines.push(`### ${d.title} (${d.status.replace(/_/g, " ")})`);
      if (d.description) lines.push(d.description);
      const cs = critByDel.get(d.id) ?? [];
      for (const c of cs) {
        lines.push(`- [${c.done ? "x" : " "}] ${c.text}`);
      }
      lines.push("");
    }
  }
  lines.push("---");
  lines.push("");
  lines.push(
    "_Generated by BriefReady. Items marked as unclear or missing are not agreed scope._",
  );
  return lines.join("\n");
}

export function briefStats(sections: BriefSection[]) {
  let total = 0;
  let client = 0;
  let ai = 0;
  let user = 0;
  for (const s of sections) {
    for (const e of s.entries) {
      total++;
      if (e.source === "client") client++;
      else if (e.source === "ai") ai++;
      else user++;
    }
  }
  return { total, client, ai, user };
}

export function deliverableProgress(deliverables: Deliverable[]) {
  const total = deliverables.length;
  const done = deliverables.filter((d) => d.status === "completed").length;
  const inProgress = deliverables.filter((d) => d.status === "in_progress").length;
  const needsClarification = deliverables.filter(
    (d) => d.status === "needs_clarification",
  ).length;
  return {
    total,
    done,
    inProgress,
    needsClarification,
    percent: total ? Math.round((done / total) * 100) : 0,
  };
}
