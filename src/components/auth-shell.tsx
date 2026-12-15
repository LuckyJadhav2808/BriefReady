"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LazyMotion, domAnimation, m } from "motion/react";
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
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-ink">
      {/* Subtle atmospheric aura + concentric orbital rings */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 50% at 50% 0%, rgba(13, 148, 136, 0.12), transparent 72%)",
        }}
      />
      <svg
        aria-hidden
        viewBox="0 0 800 800"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[720px] w-[720px] -translate-x-1/2 -translate-y-1/2 text-rule/60"
        fill="none"
      >
        <circle cx="400" cy="400" r="240" stroke="currentColor" strokeWidth="1" />
        <circle cx="400" cy="400" r="340" stroke="currentColor" strokeWidth="1" opacity="0.6" />
      </svg>

      {/* Minimal Top Bar */}
      <header className="relative z-10 flex w-full items-center justify-between px-4 py-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <Mark className="h-5 w-5 text-teal" />
          <span className="font-display text-lg font-semibold tracking-tight">
            Brief<span className="text-teal">Ready</span>
          </span>
        </Link>
        <ThemeToggle />
      </header>

      {/* Centered Luminous Auth Card */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-5 sm:py-8">
        <LazyMotion features={domAnimation}>
          <m.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[420px] rounded-3xl border border-rule bg-surface/95 p-6 shadow-[var(--shadow-lg)] backdrop-blur-md sm:p-8"
          >
            {/* Floating Brand Emblem */}
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-rule bg-bg shadow-[var(--shadow-sm)]">
              <Mark className="h-6 w-6 text-ink" />
            </div>

            <div className="text-center">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
                {title}
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-3 sm:text-sm">
                {lede}
              </p>
            </div>

            <div className="mt-6">{children}</div>
          </m.div>
        </LazyMotion>

        <div className="mt-5 text-center text-xs text-ink-4">{footer}</div>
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
