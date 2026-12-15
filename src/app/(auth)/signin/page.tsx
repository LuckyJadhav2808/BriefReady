"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { AuthShell, DemoLoginButton } from "@/components/auth-shell";
import { Button, useToast } from "@/components/ui";
import { api, ClientApiError } from "@/lib/client";

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/app";
  return raw;
}

function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { node } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await api("/api/auth/signin", { json: { email, password } });
      router.push(next);
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof ClientApiError ? e2.message : "Could not sign in.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-3">
        <div>
          <label htmlFor="email" className="sr-only">
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4" />
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-rule bg-surface-2/70 py-2.5 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-teal focus:bg-surface focus:outline-none"
              placeholder="Email"
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="sr-only">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4" />
            <input
              id="password"
              type={showPw ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-rule bg-surface-2/70 py-2.5 pl-10 pr-10 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-teal focus:bg-surface focus:outline-none"
              placeholder="Password"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-4 hover:text-ink"
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {err && (
        <div className="rounded-xl border border-coral/35 bg-coral-soft px-3.5 py-2 text-xs font-medium text-coral">
          {err}
        </div>
      )}

      <div className="flex justify-end">
        <Link
          href="/forgot"
          className="text-xs font-medium text-ink-3 hover:text-teal hover:underline"
        >
          Forgot password?
        </Link>
      </div>

      <Button type="submit" disabled={busy} className="w-full justify-center py-2.5">
        <span>{busy ? "Signing in…" : "Sign in"}</span>
        {!busy && <ArrowRight className="h-3.5 w-3.5" />}
      </Button>

      <DemoLoginButton disabled={busy} onError={setErr} />
      {node}
    </form>
  );
}

export default function SignInPage() {
  return (
    <AuthShell
      title="Sign in with email"
      lede="Turn scattered client requests into evidence-backed briefs and locked baselines."
      footer={
        <>
          No account yet?{" "}
          <Link href="/signup" className="font-medium text-ink underline underline-offset-4 hover:text-teal">
            Create one
          </Link>
        </>
      }
    >
      <Suspense fallback={null}>
        <SignInForm />
      </Suspense>
    </AuthShell>
  );
}
