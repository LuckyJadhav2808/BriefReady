"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ClientApiError } from "@/lib/client";
import { Button, Field, textareaClass, inputClass } from "@/components/ui";

const newProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters."),
  client: z.string().trim().optional(),
  sourceType: z.enum(["message", "transcript"]),
  request: z
    .string()
    .trim()
    .min(40, "Original client request must be at least 40 characters."),
});

type NewProjectValues = z.infer<typeof newProjectSchema>;

const SAMPLE = `Hi — we've got a storefront we need to get live soon. It should feel modern and really intuitive on mobile. Can you add a checkout with card payments? Also make it fast — nothing worse than a slow shop. We'd want it live by end of month probably.

Design files are with our marketing person, she can send them over. Budget is roughly what we discussed. Something like the site we saw last week, but better.`;

const SAMPLE_TRANSCRIPT = `[00:08] Client: Hey, thanks for hopping on. We need a booking portal for our 3 dental clinics where patients can pick a clinic, choose a dentist, and book a slot.
[00:24] Me: Got it — should it sync with your existing clinic calendar or is this standalone?
[00:31] Client: We use Google Calendar for each dentist right now, so two-way sync would be ideal. Also patients should get an SMS reminder 24 hours before.
[00:48] Me: We could also add an online intake PDF form if you want.
[00:55] Client: Maybe later, not sure yet. We definitely want it live before November 15 and our budget is around $6,500.`;

type Stage = "idle" | "creating" | "analyzing" | "done" | "error";

export default function NewProjectPage() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<NewProjectValues>({
    resolver: zodResolver(newProjectSchema),
    defaultValues: { name: "", client: "", sourceType: "message", request: "" },
  });
  const requestValue = watch("request") || "";
  const sourceType = watch("sourceType");

  const submit = handleSubmit(async (values) => {
    setError(null);
    setInfo(null);
    setStage("creating");
    try {
      const { project } = await api<{ project: { id: string } }>("/api/projects", {
        json: values,
      });
      setStage("analyzing");
      const res = await api<{ counts: Record<string, number>; provider: string; fallback: boolean }>(
        `/api/projects/${project.id}/analyze`,
        { json: {}, method: "POST" },
      );
      setStage("done");
      const parts = Object.entries(res.counts)
        .map(([k, v]) => `${v} ${k}`)
        .join(" · ");
      setInfo(`${parts} · engine: ${res.provider}${res.fallback ? " (fallback)" : ""}`);
      setTimeout(() => router.push(`/app/projects/${project.id}/evidence`), 700);
    } catch (e2) {
      setError(e2 instanceof ClientApiError ? e2.message : "Something went wrong.");
      setStage("error");
    }
  });

  const busy = stage === "creating" || stage === "analyzing";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.75rem,3.2vw,2.35rem)] font-semibold leading-tight tracking-[-0.02em] text-ink">
            Create new brief
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-3">
            Paste the client’s message exactly as it arrived. It is stored immutably so every
            extracted requirement points back to a verified span.
          </p>
        </div>
      </div>

      {/* 3-Step Workflow Strip */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        {[
          ["1. Save verbatim", "Original text stays untouched", "bg-teal-soft text-teal"],
          ["2. AI extraction", "Requirements, gaps & questions", "bg-amber-soft text-amber"],
          ["3. Plan & lock", "Brief, Kanban & Baseline", "bg-lavender-soft text-lavender"],
        ].map(([title, sub, cls]) => (
          <div key={title} className="rounded-xl border border-rule bg-surface p-3.5">
            <span className={`inline-block rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold ${cls}`}>
              {title}
            </span>
            <p className="mt-1.5 text-xs text-ink-3">{sub}</p>
          </div>
        ))}
      </div>

      <form
        onSubmit={submit}
        className="space-y-6 rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)] md:p-7"
      >
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Project name" htmlFor="name" error={errors.name?.message ?? error}>
            <input
              id="name"
              maxLength={160}
              {...register("name")}
              className="w-full rounded-xl border border-rule bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 focus:border-teal focus:bg-surface focus:outline-none"
              placeholder="Acme storefront rebuild"
            />
          </Field>
          <Field label="Client (optional)" htmlFor="client" error={errors.client?.message}>
            <input
              id="client"
              maxLength={160}
              {...register("client")}
              className="w-full rounded-xl border border-rule bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 focus:border-teal focus:bg-surface focus:outline-none"
              placeholder="Acme Co."
            />
          </Field>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-2">Input format</span>
            <div className="inline-flex rounded-xl border border-rule bg-surface-2 p-0.5">
              {(
                [
                  ["message", "Client message / email"],
                  ["transcript", "Discovery call transcript"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setValue("sourceType", val)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    sourceType === val
                      ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <Field
            label={
              sourceType === "transcript"
                ? "Discovery call transcript"
                : "Original client request"
            }
            htmlFor="request"
            error={errors.request?.message}
            hint={
              sourceType === "transcript"
                ? "Include speaker labels like Client: / Me: so BriefReady separates client commitments from your suggestions. Minimum 40 characters."
                : "Emails, chat logs, and briefs all work. Minimum 40 characters."
            }
          >
            <textarea
              id="request"
              rows={11}
              maxLength={60000}
              {...register("request")}
              className={`${textareaClass} rounded-xl font-mono text-sm leading-relaxed`}
              placeholder={
                sourceType === "transcript"
                  ? "[00:08] Client: We need a booking portal...\n[00:22] Me: Should it sync with your calendar?"
                  : "Paste the client's message here, verbatim…"
              }
            />
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-rule pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy} className="rounded-xl">
              {busy ? "Working…" : "Extract requirements"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              className="rounded-xl"
              onClick={() => {
                if (sourceType === "transcript") {
                  setValue("request", SAMPLE_TRANSCRIPT, { shouldValidate: true });
                  if (!getValues("name")) {
                    setValue("name", "Clinic booking portal", { shouldValidate: true });
                  }
                  if (!getValues("client")) {
                    setValue("client", "BrightSmile Clinics");
                  }
                } else {
                  setValue("request", SAMPLE, { shouldValidate: true });
                  if (!getValues("name")) {
                    setValue("name", "Acme storefront rebuild", { shouldValidate: true });
                  }
                  if (!getValues("client")) {
                    setValue("client", "Acme Co.");
                  }
                }
              }}
            >
              {sourceType === "transcript" ? "Use sample transcript" : "Use sample request"}
            </Button>
          </div>
          <span className="mono text-xs text-ink-4">
            {requestValue.trim().split(/\s+/).filter(Boolean).length} words
          </span>
        </div>

        {busy && (
          <div className="border border-teal/40 bg-teal-soft px-5 py-4">
            <div className="flex items-center gap-3 text-sm text-teal">
              <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
              {stage === "creating"
                ? "Filing the source document…"
                : "Reading for objectives, deliverables, constraints, dates and gaps…"}
            </div>
            <ol className="mono mt-3 grid gap-1 text-[0.6875rem] text-ink-3 sm:grid-cols-2">
              <li>01 · preserving original text</li>
              <li>02 · locating evidence spans</li>
              <li>03 · classifying confirmed / unclear</li>
              <li>04 · listing what is genuinely missing</li>
              <li>05 · drafting clarification questions</li>
              <li>06 · laying out the decision graph</li>
            </ol>
          </div>
        )}

        {stage === "done" && info && (
          <div className="border border-teal/40 bg-teal-soft px-5 py-4 text-sm text-teal">
            Analysis complete — {info}. Opening the Evidence Ledger…
          </div>
        )}
        {stage === "error" && error && (
          <div className="border border-coral/40 bg-coral-soft px-5 py-4 text-sm text-coral">
            {error} Your text has not been lost — edit it above and try again.
          </div>
        )}
      </form>
    </div>
  );
}
