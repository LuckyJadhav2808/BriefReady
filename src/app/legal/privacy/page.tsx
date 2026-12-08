import Link from "next/link";
import { Mark } from "@/components/landing/marks";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata = {
  title: "Privacy — BriefReady",
  description: "How BriefReady handles project data, evidence and credentials.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="border-b border-rule">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-3">
            <Mark className="h-5 w-5 text-teal" />
            <span className="font-display text-lg font-semibold">
              Brief<span className="text-teal">Ready</span>
            </span>
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/" className="text-xs uppercase tracking-widest text-ink-3">
              Home
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-16">
        <div className="label text-ink-4">Legal · Privacy</div>
        <h1 className="mt-4 font-display text-[clamp(2rem,5vw,3.5rem)] font-semibold leading-[1.02] tracking-[-0.02em]">
          What we hold, and why
        </h1>
        <p className="mt-4 text-sm text-ink-4">Last updated: January 2026</p>

        <div className="mt-10 space-y-8 text-[0.95rem] leading-relaxed text-ink-2">
          <section>
            <h2 className="font-display text-xl text-ink">Account data</h2>
            <p className="mt-2">
              We store your email address, display name and a salted scrypt hash
              of your password. We never store passwords in plain text and never
              expose authentication secrets to the browser.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">Project data</h2>
            <p className="mt-2">
              Project names, client names, original client requests, extracted
              requirements, evidence spans, clarification questions, briefs,
              deliverables, baselines and scope comparisons are stored in a
              PostgreSQL database scoped to your user ID. Queries are always
              filtered by the authenticated owner; one account cannot read
              another&apos;s projects.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">Original client requests</h2>
            <p className="mt-2">
              Source requests are treated as immutable evidence. They are not
              edited, summarised in place or overwritten by the analysis engine.
              Evidence spans are verified character-for-character against them
              before being accepted.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">AI processing</h2>
            <p className="mt-2">
              If an LLM provider key is configured by the operator, request text
              is sent to that provider for structured extraction. If no key is
              configured, analysis runs entirely on the server using the built-in
              rule engine and no text leaves the machine. Provider credentials are
              held server-side only.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">Cookies</h2>
            <p className="mt-2">
              A single HttpOnly session cookie keeps you signed in. Theme
              preference is stored in your browser&apos;s local storage. We run no
              third-party advertising or cross-site tracking.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">Your controls</h2>
            <p className="mt-2">
              You can delete any project at any time from the project settings,
              which cascades to its requirements, questions, deliverables,
              baselines and scope history. For account deletion, contact the
              operator of this deployment.
            </p>
          </section>
        </div>

        <div className="mt-14 border-t border-rule pt-6 text-sm text-ink-3">
          <Link href="/legal/terms" className="underline underline-offset-4">
            Terms of service
          </Link>
        </div>
      </main>
    </div>
  );
}
