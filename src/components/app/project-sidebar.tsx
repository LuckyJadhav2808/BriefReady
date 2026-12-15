"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  FileText,
  GitCompareArrows,
  GitFork,
  HelpCircle,
  Kanban,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
} from "lucide-react";
import { useUiStore } from "@/lib/stores/ui-store";
import { InfoTooltip } from "@/components/ui";

export type ProjectNavIcon =
  | "request"
  | "requirements"
  | "dependencies"
  | "questions"
  | "brief"
  | "kanban"
  | "baseline"
  | "scopecheck";

export interface ProjectNavItem {
  href: string;
  label: string;
  step?: string;
  icon: ProjectNavIcon;
  badge?: string | number;
  tone?: "amber" | "teal" | "neutral";
}

export interface ProjectNavGroup {
  title: string;
  items: ProjectNavItem[];
}

const ICONS: Record<ProjectNavIcon, typeof FileText> = {
  request: FileText,
  requirements: ListChecks,
  dependencies: GitFork,
  questions: HelpCircle,
  brief: BookOpen,
  kanban: Kanban,
  baseline: ShieldCheck,
  scopecheck: GitCompareArrows,
};

export function ProjectShell({
  groups,
  children,
}: {
  groups: ProjectNavGroup[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);

  const isActive = (href: string) => {
    const isRoot = /^\/app\/projects\/[^/]+$/.test(href);
    return href === pathname || (!isRoot && pathname.startsWith(`${href}/`));
  };

  return (
    <div
      className={`transition-[padding] duration-200 ${
        collapsed ? "lg:pl-[64px]" : "lg:pl-[240px]"
      }`}
    >
      {/* Fixed left rail flush to viewport left edge & top workspace bar */}
      <aside
        className={`no-print fixed top-[57px] bottom-0 left-0 z-20 hidden flex-col border-r border-rule bg-surface py-4 transition-[width] duration-200 lg:flex ${
          collapsed ? "w-[64px] px-2" : "w-60 px-3"
        }`}
      >
          <nav
            aria-label="Project sections"
            className="flex-1 space-y-5 overflow-y-auto"
          >
            {groups.map((group) => (
              <div key={group.title}>
                {!collapsed && (
                  <div className="label mb-1.5 px-2.5 text-[0.625rem] text-ink-4">
                    {group.title}
                  </div>
                )}
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = ICONS[item.icon];
                    const active = isActive(item.href);

                    const badgeTone = active
                      ? "bg-bg/20 text-bg"
                      : item.tone === "amber"
                        ? "bg-amber-soft text-amber"
                        : item.tone === "teal"
                          ? "bg-teal-soft text-teal"
                          : "border border-rule bg-surface-2 text-ink-3";

                    const linkEl = (
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex items-center rounded-xl text-[0.8125rem] font-medium transition-colors duration-150 ${
                          collapsed
                            ? "justify-center px-2 py-2.5"
                            : "gap-2.5 px-2.5 py-2"
                        } ${
                          active
                            ? "bg-ink text-bg shadow-[var(--shadow-sm)]"
                            : "text-ink-3 hover:bg-surface-2 hover:text-ink"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!collapsed && (
                          <>
                            {item.step && (
                              <span
                                className={`mono text-[0.625rem] font-semibold ${
                                  active ? "text-bg/70" : "text-ink-4"
                                }`}
                              >
                                {item.step}
                              </span>
                            )}
                            <span className="min-w-0 flex-1 truncate">
                              {item.label}
                            </span>
                            {item.badge !== undefined && (
                              <span
                                className={`mono rounded-full px-1.5 py-0.5 text-[0.5625rem] font-bold leading-none ${badgeTone}`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </>
                        )}
                        {collapsed && item.badge !== undefined && (
                          <span
                            className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${
                              item.tone === "amber"
                                ? "bg-amber"
                                : item.tone === "teal"
                                  ? "bg-teal"
                                  : "bg-ink-3"
                            }`}
                            aria-hidden
                          />
                        )}
                      </Link>
                    );

                    return (
                      <li key={item.href}>
                        {collapsed ? (
                          <InfoTooltip
                            label={
                              item.badge !== undefined
                                ? `${item.label} (${item.badge})`
                                : item.label
                            }
                          >
                            {linkEl}
                          </InfoTooltip>
                        ) : (
                          linkEl
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          {/* Docked Collapse Footer */}
          <div className="mt-3 border-t border-rule pt-3">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={`flex w-full items-center rounded-xl py-2 text-xs font-medium text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink ${
                collapsed ? "justify-center px-2" : "gap-2.5 px-2.5"
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0" />
                  <span>Collapse sidebar</span>
                </>
              )}
            </button>
          </div>
        </aside>

      {/* Main Project Column */}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
