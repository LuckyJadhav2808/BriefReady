"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthShell, DemoLoginButton } from "@/components/auth-shell";
import { Button, Field, inputClass } from "@/components/ui";
import { api, ClientApiError } from "@/lib/client";

export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await api("/api/auth/signup", { json: { name, email, password } });
      router.push("/app");
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof ClientApiError ? e2.message : "Could not create the account.");
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={
        <>
          Start with the
          <br />
          <em className="italic text-teal">first four sentences.</em>
        </>
      }
      lede="Create an account, paste a real client request, and see what it actually contains."
      footer={
        <>
          Already registered?{" "}
          <Link href="/signin" className="text-ink underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-6">
        <Field label="Name" htmlFor="name">
          <input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
            placeholder="Aarav Sharma"
            autoComplete="name"
          />
        </Field>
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
        <Field
          label="Password"
          htmlFor="password"
          hint="At least 10 characters. Stored as a salted scrypt hash."
        >
          <input
            id="password"
            type="password"
            required
            minLength={10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            placeholder="••••••••••"
            autoComplete="new-password"
          />
        </Field>

        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Creating…" : "Create account"}
        </Button>

        <DemoLoginButton disabled={busy} onError={setErr} />
      </form>
    </AuthShell>
  );
}
