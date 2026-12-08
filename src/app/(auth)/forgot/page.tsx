"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Button, Field, inputClass } from "@/components/ui";
import { api, ClientApiError } from "@/lib/client";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ devLink?: string }>("/api/auth/forgot", {
        json: { email },
      });
      setSent(true);
      setDevLink(res.devLink ?? null);
    } catch (e2) {
      setErr(e2 instanceof ClientApiError ? e2.message : "Could not send the link.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={
        <>
          Reset your
          <br />
          <em className="italic text-teal">password.</em>
        </>
      }
      lede="We will issue a single-use link that expires in 30 minutes."
      footer={
        <>
          Remembered it?{" "}
          <Link href="/signin" className="text-ink underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      {sent ? (
        <div className="border border-teal/40 bg-teal-soft p-5">
          <div className="label text-teal">Link requested</div>
          <p className="mt-3 text-sm leading-relaxed text-ink-2">
            If an account exists for that address, a reset link has been issued.
            Check your inbox — and the server log if this deployment has no mail
            provider configured.
          </p>
          {devLink && (
            <a
              href={devLink}
              className="mono mt-4 inline-block break-all text-xs text-teal underline"
            >
              {devLink}
            </a>
          )}
          <div className="mt-4">
            <Link href="/signin" className="text-xs text-ink-3 underline">
              Back to sign in
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-6">
          <Field label="Email" htmlFor="email" error={err}>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              placeholder="you@studio.com"
              autoComplete="email"
            />
          </Field>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
