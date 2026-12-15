"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Mark } from "@/components/landing/marks";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui";
import { api, ClientApiError } from "@/lib/client";

export function AuthShell({
  title,
  lede,
  children,
  footer,
}: {
  title: ReactNode;
  lede: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      {/* Top Bar */}
      <header className="flex w-full items-center justify-between border-b border-rule bg-surface/95 px-4 py-3 backdrop-blur-sm sm:px-6 sm:py-3.5">
        <Link href="/" className="flex items-center gap-2.5">
          <Mark className="h-5 w-5 text-teal" />
          <span className="font-display text-lg font-semibold tracking-tight">
            Brief<span className="text-teal">Ready</span>
          </span>
        </Link>
        <ThemeToggle />
      </header>

      {/* Centered Woday-style Auth Card */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-5 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md rounded-2xl border border-rule bg-surface p-5 shadow-[var(--shadow-md)] sm:p-7 md:p-8"
        >
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink md:text-[1.75rem]">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-3">{lede}</p>
          <div className="mt-7">{children}</div>
        </motion.div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[0.6875rem] text-ink-3">
          <span className="rounded-full border border-rule bg-surface px-3 py-1">
            Verbatim evidence
          </span>
          <span className="rounded-full border border-rule bg-surface px-3 py-1">
            Immutable baselines
          </span>
          <span className="rounded-full border border-rule bg-surface px-3 py-1">
            Demo account ready
          </span>
        </div>

        <div className="mt-4 text-center text-xs text-ink-4">{footer}</div>
      </main>
    </div>
  );
}

export function DemoLoginButton({
  disabled = false,
  onError,
}: {
  disabled?: boolean;
  onError: (msg: string) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const handleDemo = async () => {
    setBusy(true);
    try {
      await api("/api/auth/demo", { method: "POST", json: {} });
      router.push("/app");
      router.refresh();
    } catch (e) {
      onError(e instanceof ClientApiError ? e.message : "Could not open demo account.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-rule pt-5">
      <div className="rounded-xl border border-rule bg-surface-2/60 p-3 text-xs">
        <div className="font-semibold text-ink">Judge / Demo Credentials</div>
        <div className="mt-1.5 grid gap-1 font-mono text-[0.72rem] text-ink-2">
          <div>
            Email: <span className="select-all font-semibold text-ink">demo@briefready.app</span>
          </div>
          <div>
            Password:{" "}
            <span className="select-all font-semibold text-ink">Demo@BriefReady2026</span>
          </div>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={disabled || busy}
        onClick={() => void handleDemo()}
        className="w-full"
      >
        {busy ? "Preparing demo…" : "One-Click Demo Workspace"}
      </Button>
      <p className="text-center text-xs text-ink-4">
        Pre-seeded with Evidence Ledger, Dependency Graph, Client Portal, Baseline v1, and
        ScopeGuard.
      </p>
    </div>
  );
}
