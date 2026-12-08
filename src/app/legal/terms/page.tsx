import Link from "next/link";
import { Mark } from "@/components/landing/marks";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata = {
  title: "Terms — BriefReady",
  description: "Terms of service for BriefReady.",
};

export default function TermsPage() {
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
        <div className="label text-ink-4">Legal · Terms</div>
        <h1 className="mt-4 font-display text-[clamp(2rem,5vw,3.5rem)] font-semibold leading-[1.02] tracking-[-0.02em]">
          The terms, plainly
        </h1>
        <p className="mt-4 text-sm text-ink-4">Last updated: January 2026</p>

        <div className="mt-10 space-y-8 text-[0.95rem] leading-relaxed text-ink-2">
          <section>
            <h2 className="font-display text-xl text-ink">1. What BriefReady is</h2>
            <p className="mt-2">
              BriefReady is a project clarity and scope protection tool. It
              structures information you supply. It is not a law firm, not a
              contract generator and not a substitute for professional advice.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">
              2. Evidence, not guarantees
            </h2>
            <p className="mt-2">
              Every classification, confidence signal and dependency edge is an
              aid to judgement. Confirmed items are only confirmed because they
              are traceable to text you supplied. Unclear and missing items are
              explicitly not agreements. You remain responsible for what you
              accept with a client.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">3. Your content</h2>
            <p className="mt-2">
              You confirm you have the right to process the client material you
              paste into the product. You own your project data. You can export
              briefs as Markdown or PDF and delete projects at any time.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">4. Acceptable use</h2>
            <p className="mt-2">
              Do not attempt to access other users&apos; projects, probe the
              service, overload expensive endpoints or upload material you are not
              permitted to process. Rate limits are applied to account creation
              and analysis runs.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">5. Availability</h2>
            <p className="mt-2">
              The service is provided as available. Baselines you approve are
              stored immutably, but you should export important briefs for your
              own records.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl text-ink">6. Changes</h2>
            <p className="mt-2">
              We may update these terms. Material changes will be dated above.
              Continued use after a change constitutes acceptance.
            </p>
          </section>
        </div>

        <div className="mt-14 border-t border-rule pt-6 text-sm text-ink-3">
          <Link href="/legal/privacy" className="underline underline-offset-4">
            Privacy policy
          </Link>
        </div>
      </main>
    </div>
  );
}
