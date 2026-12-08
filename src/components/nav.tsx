"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export interface NavItem {
  href: string;
  label: string;
  index?: string;
  badge?: string | number;
}

export function NavList({
  items,
  orientation = "vertical",
}: {
  items: NavItem[];
  orientation?: "vertical" | "horizontal";
}) {
  const pathname = usePathname();
  const isVertical = orientation === "vertical";
  return (
    <nav
      className={
        isVertical
          ? "flex flex-col gap-1"
          : "inline-flex flex-wrap items-center gap-1 rounded-xl border border-rule bg-surface p-1"
      }
    >
      {items.map((item) => {
        const isRootTab =
          item.href === "/app" ||
          item.href === "/app/projects" ||
          /^\/app\/projects\/[^/]+$/.test(item.href);
        const active =
          item.href === pathname ||
          (!isRootTab && pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            title={item.label}
            aria-current={active ? "page" : undefined}
            className={
              isVertical
                ? `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[0.8125rem] font-medium transition-all duration-150 ${
                    active
                      ? "bg-ink text-bg shadow-[var(--shadow-sm)]"
                      : "text-ink-3 hover:bg-surface-2 hover:text-ink"
                  }`
                : `relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.75rem] font-semibold tracking-[0.04em] transition-all duration-150 ${
                    active
                      ? "bg-ink text-bg shadow-[var(--shadow-sm)]"
                      : "text-ink-3 hover:bg-surface-2 hover:text-ink"
                  }`
            }
          >
            {item.index && (
              <span
                className={`mono shrink-0 text-[0.625rem] ${
                  active ? "text-teal" : "text-ink-4"
                }`}
              >
                {item.index}
              </span>
            )}
            <span className={isVertical ? "truncate" : ""}>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className={`mono rounded-full px-1.5 py-0.5 text-[0.5625rem] font-bold leading-none ${
                  active
                    ? "bg-bg/20 text-bg"
                    : "border border-rule bg-bg text-ink-3"
                } ${isVertical ? "ml-auto" : ""}`}
              >
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await fetch("/api/auth/signout", { method: "POST" });
          router.push("/signin");
          router.refresh();
        } finally {
          setBusy(false);
        }
      }}
      className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-ink-3 transition-colors hover:text-coral disabled:opacity-50"
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}

/** Warns before leaving with unsaved edits. */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
}
