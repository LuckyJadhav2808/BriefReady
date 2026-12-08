"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthShell, DemoLoginButton } from "@/components/auth-shell";
import { Button, Field, inputClass, useToast } from "@/components/ui";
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
    <form onSubmit={submit} className="space-y-6">
      <Field label="Email" htmlFor="email" error={err}>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
          placeholder="you@studio.com"
        />
      </Field>
      <Field label="Password" htmlFor="password">
        <input
          id="password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
          placeholder="••••••••••"
        />
      </Field>

      <div className="flex items-center justify-between">
        <Link
          href="/forgot"
          className="text-xs text-ink-3 underline underline-offset-4 hover:text-teal"
        >
          Forgot password?
        </Link>
        <Button type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </div>

      <DemoLoginButton disabled={busy} onError={setErr} />
      {node}
    </form>
  );
}

export default function SignInPage() {
  return (
    <AuthShell
      title={
        <>
          Welcome back.
          <br />
          <em className="italic text-teal">The record is waiting.</em>
        </>
      }
      lede="Sign in to your clarity workspace — projects, evidence ledgers and approved baselines."
      footer={
        <>
          No account yet?{" "}
          <Link href="/signup" className="text-ink underline underline-offset-4">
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
