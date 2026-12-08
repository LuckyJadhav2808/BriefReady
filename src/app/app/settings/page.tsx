"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { Badge, Button, Field, inputClass, Spinner, useToast } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignOutButton } from "@/components/nav";

interface Me {
  user: {
    id: string;
    email: string;
    name: string;
    createdAt: string;
  } | null;
}

export default function SettingsPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me["user"]>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const { node, ok, error: fail } = useToast();

  useEffect(() => {
    api<Me>("/api/auth/me")
      .then((r) => {
        setMe(r.user);
        setName(r.user?.name ?? "");
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const rename = async () => {
    setBusy(true);
    try {
      const res = await api<{ user: Me["user"] }>("/api/account", {
        method: "PATCH",
        json: { name },
      });
      setMe((prev) => (prev ? { ...prev, name: res.user?.name ?? name.trim() } : prev));
      router.refresh();
      ok("Name updated.");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not update the name.");
    } finally {
      setBusy(false);
    }
  };

  if (loading)
    return (
      <div className="flex items-center gap-3 py-16 text-ink-3">
        <Spinner /> Loading settings…
      </div>
    );

  const initials = (name || me?.email || "U")
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {node}

      <div>
        <h1 className="font-display text-[clamp(1.75rem,3.2vw,2.35rem)] font-semibold leading-tight tracking-[-0.02em] text-ink">
          Settings
        </h1>
        <p className="mt-1 text-sm text-ink-3">
          Manage your profile, theme preference, and workspace security.
        </p>
      </div>

      {/* 1. Profile Card */}
      <section className="rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]">
        <div className="flex items-center gap-3.5 border-b border-rule pb-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-soft text-sm font-bold text-teal">
            {initials}
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-ink">
              Profile
            </h2>
            <p className="truncate text-xs text-ink-3">
              {me?.email ?? "Workspace account"}
              {me && ` · member since ${new Date(me.createdAt).toISOString().slice(0, 10)}`}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field label="Display name" htmlFor="s-name">
            <input
              id="s-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-rule bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 focus:border-teal focus:bg-surface focus:outline-none"
            />
          </Field>
          <Field label="Email" htmlFor="s-email" hint="Sign-in address">
            <input
              id="s-email"
              value={me?.email ?? ""}
              readOnly
              className="w-full rounded-xl border border-rule bg-surface-2 px-3.5 py-2.5 text-sm text-ink-4 focus:outline-none"
            />
          </Field>
        </div>

        <div className="mt-5">
          <Button
            onClick={() => void rename()}
            disabled={busy || name.trim().length < 1}
            className="rounded-xl"
          >
            {busy ? "Saving…" : "Save name"}
          </Button>
        </div>
      </section>

      {/* 2. Appearance Card */}
      <section className="rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">
              Appearance
            </h2>
            <p className="mt-1 text-xs text-ink-3">
              Switch between light and dark theme. Saved locally in your browser.
            </p>
          </div>
          <ThemeToggle />
        </div>
      </section>

      {/* 3. Data & Security Card */}
      <section className="rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]">
        <h2 className="font-display text-base font-semibold text-ink">
          Security &amp; Data Isolation
        </h2>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-ink-3">
          <li>• Projects, sources, and briefs are strictly scoped to your account.</li>
          <li>• Passwords use salted scrypt hashes; sessions live in an HttpOnly cookie.</li>
          <li>• Original client requests are stored verbatim and never rewritten.</li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Badge tone="teal">Row-scoped queries</Badge>
          <Badge tone="neutral">HttpOnly session</Badge>
          <Badge tone="lavender">Server-side keys</Badge>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-rule pt-4">
          <SignOutButton />
          <Link href="/" className="text-xs font-medium text-ink-3 hover:text-ink">
            Back to public site →
          </Link>
        </div>
      </section>
    </div>
  );
}
