"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Button, Field, inputClass } from "@/components/ui";
import { api, ClientApiError } from "@/lib/client";

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await api("/api/auth/reset", { json: { token, password } });
      router.push("/signin?next=/app");
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof ClientApiError ? e2.message : "Could not reset the password.");
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <div className="border border-coral/40 bg-coral-soft p-5 text-sm text-coral">
        This reset link is missing its token. Request a new one from the{" "}
        <Link href="/forgot" className="underline">
          forgot password page
        </Link>
        .
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <Field
        label="New password"
        htmlFor="password"
        error={err}
        hint="At least 10 characters."
      >
        <input
          id="password"
          type="password"
          required
          minLength={10}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
          autoComplete="new-password"
          placeholder="••••••••••"
        />
      </Field>
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? "Updating…" : "Set new password"}
      </Button>
    </form>
  );
}

export default function ResetPage() {
  return (
    <AuthShell
      title={
        <>
          Choose a new
          <br />
          <em className="italic text-teal">password.</em>
        </>
      }
      lede="The link is single use. Once submitted, it cannot be replayed."
      footer={
        <>
          Changed your mind?{" "}
          <Link href="/signin" className="text-ink underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <Suspense fallback={null}>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
