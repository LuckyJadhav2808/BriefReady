import type { ScopeItem } from "@/db/schema";

export type ReplyTone = "collaborative" | "firm" | "executive";

export interface ScopeReplyInput {
  projectName: string;
  clientName?: string | null;
  baselineVersion: number;
  tone: ReplyTone;
  items: Pick<
    ScopeItem,
    "classification" | "state" | "newText" | "originalText" | "estimatedHours" | "estimatedCost"
  >[];
}

function formatEstimate(hours?: number | null, cost?: number | null): string {
  const parts: string[] = [];
  if (typeof hours === "number" && hours > 0) parts.push(`+${hours}h`);
  if (typeof cost === "number" && cost > 0) parts.push(`+$${cost.toLocaleString()}`);
  return parts.length ? ` (${parts.join(" · ")})` : "";
}

export function summarizeScopeEstimates(
  items: Pick<ScopeItem, "state" | "classification" | "estimatedHours" | "estimatedCost">[],
) {
  let totalHours = 0;
  let totalCost = 0;
  let estimatedCount = 0;
  for (const it of items) {
    if (it.classification === "included") continue;
    const h = it.estimatedHours ?? 0;
    const c = it.estimatedCost ?? 0;
    if (h > 0 || c > 0) {
      estimatedCount++;
      totalHours += h;
      totalCost += c;
    }
  }
  return { totalHours, totalCost, estimatedCount };
}

export function buildBoundarySafeReply(input: ScopeReplyInput): string {
  if (!input.items.length) return "";
  const client = input.clientName?.trim() ? ` ${input.clientName.trim()}` : "";
  const accepted = input.items.filter((i) => i.state === "accepted");
  const rejected = input.items.filter((i) => i.state === "rejected");
  const clarify = input.items.filter((i) => i.state === "clarify");
  const included = input.items.filter(
    (i) => i.state === "pending" && i.classification === "included",
  );
  const pendingOutOfScope = input.items.filter(
    (i) => i.state === "pending" && i.classification !== "included",
  );

  const { totalHours, totalCost } = summarizeScopeEstimates(input.items);

  const opener =
    input.tone === "collaborative"
      ? `Thanks for sharing these ideas for ${input.projectName}! I reviewed each point against our approved Baseline v${input.baselineVersion} so we keep our launch on track:`
      : input.tone === "firm"
        ? `Thank you for the update on ${input.projectName}. I compared these requests against our locked Baseline v${input.baselineVersion} to keep scope and delivery predictable:`
        : `Summary of scope alignment for ${input.projectName} (compared against Baseline v${input.baselineVersion}):`;

  const lines: string[] = [`Hi${client},`, "", opener];

  if (included.length || accepted.length) {
    lines.push(
      "",
      input.tone === "executive"
        ? "1. In Scope / Approved Additions:"
        : "Included / Approved for this build:",
    );
    for (const it of [...included, ...accepted]) {
      lines.push(`• ${it.newText}${formatEstimate(it.estimatedHours, it.estimatedCost)}`);
    }
  }

  const changeOrderItems = [...rejected, ...pendingOutOfScope];
  if (changeOrderItems.length) {
    const header =
      input.tone === "collaborative"
        ? "Outside our v1 Baseline (happy to add via a quick Change Order or Phase 2):"
        : input.tone === "firm"
          ? "Out of Scope for Baseline v" +
            input.baselineVersion +
            " (requires a separate Change Order before work begins):"
          : "Out-of-Scope Items (Change Order Required):";
    lines.push("", header);
    for (const it of changeOrderItems) {
      const ref = it.originalText ? ` [changes: “${it.originalText.slice(0, 70)}”]` : "";
      lines.push(`• ${it.newText}${formatEstimate(it.estimatedHours, it.estimatedCost)}${ref}`);
    }
  }

  if (clarify.length) {
    lines.push("", "Needs quick clarification before we estimate:");
    for (const it of clarify) {
      lines.push(`• ${it.newText}`);
    }
  }

  if (totalHours > 0 || totalCost > 0) {
    const summaryParts = [
      totalHours > 0 ? `+${totalHours} hours` : null,
      totalCost > 0 ? `+$${totalCost.toLocaleString()}` : null,
    ].filter(Boolean);
    lines.push("", `Estimated Change-Order Impact: ${summaryParts.join(" / ")}.`);
  }

  const closer =
    input.tone === "collaborative"
      ? "Let me know which additions you'd like to include in a Change Order and I'll send the updated timeline right over!"
      : input.tone === "firm"
        ? "Please confirm if you would like a formal Change Order for the out-of-scope items, or if we should keep them deferred to Phase 2."
        : "Next step: confirm Change Order approval or defer out-of-scope items to Phase 2.";

  lines.push("", closer, "", "Best,");
  return lines.join("\n");
}
