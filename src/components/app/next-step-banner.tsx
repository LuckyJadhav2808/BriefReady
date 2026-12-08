"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useProject } from "@/lib/use-project";
import { deliverableProgress } from "@/lib/brief";

export function NextStepBanner({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const { data } = useProject(projectId);
  if (!data) return null;

  const base = `/app/projects/${projectId}`;
  const reqs = data.requirements;
  const unclearCount = reqs.filter((r) => r.classification !== "confirmed").length;
  const openQs = data.questions.filter((q) => q.status === "open").length;
  const latestBaseline = data.baselines[0];
  const { done, total } = deliverableProgress(data.deliverables);

  let prompt: { message: string; cta: string; href: string } | null = null;

  if (pathname === `${base}/evidence`) {
    prompt =
      openQs > 0
        ? {
            message: `${reqs.length} requirements traced (${unclearCount} unclear or missing).`,
            cta: `Review ${openQs} clarification question${openQs === 1 ? "" : "s"}`,
            href: `${base}/questions`,
          }
        : {
            message: `${reqs.length} requirements traced and all clarifications resolved.`,
            cta: "Review Project Brief",
            href: `${base}/brief`,
          };
  } else if (pathname === `${base}/graph`) {
    prompt =
      openQs > 0
        ? {
            message: `Dependency graph highlights ${unclearCount} unresolved requirement${unclearCount === 1 ? "" : "s"}.`,
            cta: `Resolve ${openQs} open question${openQs === 1 ? "" : "s"}`,
            href: `${base}/questions`,
          }
        : {
            message: "Dependencies mapped with no open clarification questions.",
            cta: "Open Project Brief",
            href: `${base}/brief`,
          };
  } else if (pathname === `${base}/questions`) {
    prompt =
      openQs > 0
        ? {
            message: `${openQs} open question${openQs === 1 ? "" : "s"} awaiting client clarity.`,
            cta: "Preview Project Brief",
            href: `${base}/brief`,
          }
        : {
            message: "All clarification questions resolved.",
            cta: latestBaseline ? "Review Deliverables" : "Approve Baseline",
            href: latestBaseline ? `${base}/deliverables` : `${base}/baseline`,
          };
  } else if (pathname === `${base}/brief`) {
    prompt = {
      message: "Brief auto-saves as you refine sections.",
      cta: total > 0 ? `Track ${done}/${total} Deliverables` : "Add Deliverables",
      href: `${base}/deliverables`,
    };
  } else if (pathname === `${base}/deliverables`) {
    prompt = latestBaseline
      ? {
          message: `${done}/${total} deliverables completed under Baseline v${latestBaseline.version}.`,
          cta: "Check drift in ScopeGuard",
          href: `${base}/scopeguard`,
        }
      : {
          message: `${done}/${total} deliverables tracked.`,
          cta: "Lock Baseline to unlock ScopeGuard",
          href: `${base}/baseline`,
        };
  } else if (pathname === `${base}/baseline`) {
    if (latestBaseline) {
      prompt = {
        message: `Baseline v${latestBaseline.version} is locked and immutable.`,
        cta: "Test ScopeGuard with a new message",
        href: `${base}/scopeguard`,
      };
    }
  } else if (pathname === `${base}/scopeguard`) {
    if (!latestBaseline) {
      prompt = {
        message: "ScopeGuard needs an approved reference snapshot first.",
        cta: "Go to Baseline",
        href: `${base}/baseline`,
      };
    }
  }

  if (!prompt) return null;

  return (
    <div className="no-print mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3 text-xs">
      <span className="text-ink-3">{prompt.message}</span>
      <Link
        href={prompt.href}
        className="inline-flex items-center gap-1.5 font-semibold text-teal transition-colors hover:text-ink"
      >
        <span>Next: {prompt.cta}</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
