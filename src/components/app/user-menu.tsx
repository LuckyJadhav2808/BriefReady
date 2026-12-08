"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { ChevronDown, LogOut, Settings } from "lucide-react";

export function UserMenu({
  name,
  email,
  initials,
}: {
  name: string;
  email: string;
  initials: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    setBusy(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      router.push("/signin");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-full border border-rule bg-surface-2 py-1 pl-1.5 pr-2.5 text-xs font-medium text-ink-2 transition-colors hover:border-rule-strong hover:text-ink focus:outline-none"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-soft text-[0.625rem] font-bold text-teal">
            {initials}
          </span>
          <span className="hidden max-w-[120px] truncate sm:inline">
            {name || email}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-ink-4" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-56 rounded-2xl border border-rule bg-surface p-1.5 shadow-[var(--shadow-lg)]"
        >
          <div className="border-b border-rule px-3 py-2.5">
            <div className="truncate text-xs font-semibold text-ink">
              {name || "Workspace"}
            </div>
            <div className="truncate text-[0.6875rem] text-ink-3">{email}</div>
          </div>

          <div className="py-1">
            <DropdownMenu.Item asChild>
              <Link
                href="/app/settings"
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink-2 outline-none transition-colors hover:bg-surface-2 hover:text-ink focus:bg-surface-2 focus:text-ink"
              >
                <Settings className="h-3.5 w-3.5 text-ink-3" />
                <span>Settings</span>
              </Link>
            </DropdownMenu.Item>
          </div>

          <div className="border-t border-rule pt-1">
            <DropdownMenu.Item
              disabled={busy}
              onSelect={(e) => {
                e.preventDefault();
                void signOut();
              }}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-coral outline-none transition-colors hover:bg-coral-soft focus:bg-coral-soft disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{busy ? "Signing out…" : "Sign out"}</span>
            </DropdownMenu.Item>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
