import { MotionShell } from "@/components/landing/motion-shell";
import { Hero } from "@/components/landing/hero";
import {
  ChapterAmbiguity,
  ChapterEvidence,
  ChapterDependencies,
  ChapterScope,
  ChapterResult,
} from "@/components/landing/chapters";
import {
  SiteNav,
  Innovations,
  HowItWorks,
  Benefits,
  FinalCta,
  Footer,
} from "@/components/landing/sections";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <MotionShell>
      <div className="min-h-screen bg-bg text-ink">
        <SiteNav />
        <main>
          <Hero />

          {/* narrative preface */}
          <section className="border-y border-rule py-16 md:py-24">
            <div className="mx-auto max-w-[1600px] px-5 md:px-8">
              <div className="grid gap-8 lg:grid-cols-[0.3fr_0.7fr]">
                <div className="label text-ink-4">The story of a request</div>
                <p className="max-w-4xl font-display text-[clamp(1.25rem,2.6vw,2rem)] leading-[1.35] tracking-[-0.01em] text-ink-2">
                  A client writes four sentences. Somewhere inside them are a
                  deadline, a payment provider, a performance bar and three
                  decisions nobody has made yet.{" "}
                  <span className="text-ink">
                    Your job is to find them before the invoice does.
                  </span>
                </p>
              </div>
            </div>
          </section>

          <ChapterAmbiguity />
          <ChapterEvidence />
          <ChapterDependencies />
          <ChapterScope />
          <ChapterResult />

          <Benefits />
          <Innovations />
          <HowItWorks />
          <FinalCta />
        </main>
        <Footer />
      </div>
    </MotionShell>
  );
}
