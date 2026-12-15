"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useProject } from "@/lib/use-project";
import { deliverableProgress } from "@/lib/brief";

interface StepPrompt {
  step: string;
  title: string;
  instruction: string;
  cta: string;
  href: string;
}

export function NextStepBanner({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const { data } = useProject(projectId);
  if (!data) return null;

  const base = `/app/projects/${projectId}`;
  const reqs = data.requirements;
  const unclearCount = reqs.filter((r) => r.classification !== "confirmed").length;
  const openQs = data.questions.filter((q) => q.status === "open").length;
  const answeredQs = data.questions.filter((q) => q.status === "answered").length;
  const latestBaseline = data.baselines[0];
  const { done, total } = deliverableProgress(data.deliverables);

  let prompt: StepPrompt | null = null;

  if (pathname === base) {
    prompt =
      reqs.length === 0
        ? {
            step: "Step 1 of 8",
            title: "Start here",
            instruction:
              "Review the original client message below and run AI extraction to pull out requirements and gaps.",
            cta: "Open Requirements",
            href: `${base}/evidence`,
          }
        : openQs > 0
          ? {
              step: "Step 1 of 8",
              title: "Project Overview",
              instruction: `${reqs.length} requirements extracted and ${openQs} open question${openQs === 1 ? "" : "s"} need client answers.`,
              cta: "Inspect Requirements",
              href: `${base}/evidence`,
            }
          : {
              step: "Step 1 of 8",
              title: "Project Overview",
              instruction: latestBaseline
                ? `Baseline v${latestBaseline.version} is locked. Compare new client messages in Scope Check.`
                : "Requirements and questions are ready. Review your Brief or lock a Baseline.",
              cta: latestBaseline ? "Open Scope Check" : "Review Project Brief",
              href: latestBaseline ? `${base}/scopeguard` : `${base}/brief`,
            };
  } else if (pathname === `${base}/evidence`) {
    prompt =
      openQs > 0
        ? {
            step: "Step 2 of 8",
            title: "Verify Requirements",
            instruction:
              "Click any item to see its exact quote in the client message. Confirm or edit items, then answer open questions.",
            cta: `Review ${openQs} Open Question${openQs === 1 ? "" : "s"}`,
            href: `${base}/questions`,
          }
        : {
            step: "Step 2 of 8",
            title: "Verify Requirements",
            instruction:
              "All requirements and clarifications are resolved. Review the Project Brief next.",
            cta: "Review Project Brief",
            href: `${base}/brief`,
          };
  } else if (pathname === `${base}/graph`) {
    prompt =
      openQs > 0
        ? {
            step: "Step 3 of 8",
            title: "See What Blocks What",
            instruction: `Click any highlighted node to inspect or confirm it. ${unclearCount} unresolved item${unclearCount === 1 ? "" : "s"} remain.`,
            cta: `Answer ${openQs} Open Question${openQs === 1 ? "" : "s"}`,
            href: `${base}/questions`,
          }
        : {
            step: "Step 3 of 8",
            title: "Dependencies Clear",
            instruction: "No open blockers remain in the dependency graph.",
            cta: "Open Project Brief",
            href: `${base}/brief`,
          };
  } else if (pathname === `${base}/questions`) {
    prompt =
      openQs > 0
        ? {
            step: "Step 4 of 8",
            title: "Get Client Answers",
            instruction:
              "Send the no-login Share client link (or record answers here), then click Sync answers -> Brief.",
            cta: "Preview Project Brief",
            href: `${base}/brief`,
          }
        : {
            step: "Step 4 of 8",
            title: "Questions Resolved",
            instruction:
              answeredQs > 0
                ? "Click Sync answers -> Brief if you haven't synced yet, then review your Brief."
                : "All clarification questions are resolved.",
            cta: latestBaseline ? "Open Tasks & Kanban" : "Review Project Brief",
            href: latestBaseline ? `${base}/deliverables` : `${base}/brief`,
          };
  } else if (pathname === `${base}/brief`) {
    prompt = {
      step: "Step 5 of 8",
      title: "Finalize Scope Brief",
      instruction:
        "Edit any section inline (auto-saves), switch to Preview to export Markdown or PDF, then check Deliverables.",
      cta: total > 0 ? `Track ${done}/${total} Deliverables` : "Add Deliverables",
      href: `${base}/deliverables`,
    };
  } else if (pathname === `${base}/deliverables`) {
    prompt = latestBaseline
      ? {
          step: "Step 6 of 8",
          title: "Track Deliverables",
          instruction: `Move cards across columns and check off acceptance criteria (${done}/${total} done under Baseline v${latestBaseline.version}).`,
          cta: "Open Scope Check",
          href: `${base}/scopeguard`,
        }
      : {
          step: "Step 6 of 8",
          title: "Track Deliverables",
          instruction:
            "Confirm what you will deliver and check acceptance criteria, then lock your Baseline.",
          cta: "Lock Baseline",
          href: `${base}/baseline`,
        };
  } else if (pathname === `${base}/baseline`) {
    prompt = latestBaseline
      ? {
          step: "Step 7 of 8",
          title: "Baseline Locked",
          instruction: `Baseline v${latestBaseline.version} is saved as an immutable snapshot. Use Scope Check whenever the client sends new asks.`,
          cta: "Open Scope Check",
          href: `${base}/scopeguard`,
        }
      : {
          step: "Step 7 of 8",
          title: "Lock Approved Scope",
          instruction:
            "Review the summary below and click Approve Baseline to freeze v1 and unlock Scope Check.",
          cta: "Go to Scope Check",
          href: `${base}/scopeguard`,
        };
  } else if (pathname === `${base}/scopeguard`) {
    prompt = latestBaseline
      ? {
          step: "Step 8 of 8",
          title: "Catch Scope Creep",
          instruction:
            "Paste any follow-up email or message below to see what is new scope vs. already included, estimate +Hours/+$, and draft a reply.",
          cta: "Back to Overview",
          href: base,
        }
      : {
          step: "Step 8 of 8",
          title: "Baseline Required",
          instruction:
            "Approve your Project Brief on Step 07 first so Scope Check has a locked snapshot to compare against.",
          cta: "Go to Approved Baseline",
          href: `${base}/baseline`,
        };
  }

  if (!prompt) return null;

  return (
    <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule bg-surface px-4 py-2.5 text-xs shadow-[var(--shadow-sm)]">
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <span className="mono shrink-0 rounded-full bg-teal-soft px-2.5 py-0.5 text-[0.6875rem] font-semibold text-teal">
          {prompt.step}
        </span>
        <span className="font-semibold text-ink">{prompt.title}:</span>
        <span className="text-ink-3">{prompt.instruction}</span>
      </div>
      <Link
        href={prompt.href}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-bg transition-transform hover:-translate-y-px"
      >
        <span>Next: {prompt.cta}</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
