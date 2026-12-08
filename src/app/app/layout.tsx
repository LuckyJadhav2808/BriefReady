import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { ThemeToggle } from "@/components/theme-toggle";
import { NavList } from "@/components/nav";
import { UserMenu } from "@/components/app/user-menu";
import { Mark } from "@/components/landing/marks";

const GLOBAL_ITEMS = [
  { href: "/app", label: "Overview" },
  { href: "/app/projects", label: "Projects" },
];

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin?next=/app");

  const initials = (user.name || user.email || "U")
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      {/* ---- Single-Row Full-Width Top Workspace Bar ---- */}
      <header className="no-print sticky top-0 z-30 border-b border-rule bg-surface/95 backdrop-blur-sm">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex flex-wrap items-center gap-5">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-ink"
              aria-label="BriefReady home"
            >
              <Mark className="h-5 w-5 shrink-0 text-teal" />
              <span className="font-display text-lg font-semibold tracking-tight">
                Brief<span className="text-teal">Ready</span>
              </span>
            </Link>

            <NavList items={GLOBAL_ITEMS} orientation="horizontal" />
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/app/projects/new"
              className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-bg transition-transform hover:-translate-y-px"
            >
              + New brief
            </Link>
            <ThemeToggle />
            <UserMenu name={user.name} email={user.email} initials={initials} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-6 md:px-8 md:py-8">
        {children}
      </main>
    </div>
  );
}
