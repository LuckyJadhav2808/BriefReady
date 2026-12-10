"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCompletion } from "@ai-sdk/react";
import { useReactToPrint } from "react-to-print";
import { DropdownMenu } from "radix-ui";
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  HelpCircle,
  Link2,
  MoreHorizontal,
  PenLine,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { api, ClientApiError, copyText, download } from "@/lib/client";
import {
  Badge,
  Button,
  DialogModal,
  EmptyState,
  InfoTooltip,
  Spinner,
  useToast,
} from "@/components/ui";
import { Markdown } from "@/components/ui/markdown";
import { useProject } from "@/lib/use-project";
import { useUnsavedGuard } from "@/components/nav";
import {
  SOURCE_META,
  briefStats,
  toMarkdown,
  uid,
  type BriefSection,
} from "@/lib/brief";

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";
type EntrySource = "client" | "ai" | "user";
type SourceFilter = "all" | EntrySource;

export default function BriefPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useProject(id);
  const { node, ok, error: fail } = useToast();

  const [title, setTitle] = useState("");
  const [sections, setSections] = useState<BriefSection[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [summaryDismissed, setSummaryDismissed] = useState(false);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loaded = useRef(false);
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: title || "Project Brief",
  });

  const {
    completion: aiSummary,
    complete: generateAiSummary,
    isLoading: aiSummaryLoading,
  } = useCompletion({
    api: `/api/projects/${id}/brief/summary`,
    streamProtocol: "text",
    onError: (e) => fail(e.message || "Could not stream summary."),
  });

  useEffect(() => {
    if (!data?.brief || loaded.current) return;
    loaded.current = true;
    setTitle(data.brief.title);
    setSections(data.brief.sections as unknown as BriefSection[]);
    setSavedAt(new Date(data.brief.savedAt).toISOString());
  }, [data]);

  const dirty = saveState === "dirty";
  useUnsavedGuard(dirty);

  const save = async (manual = false, nextTitle = title, nextSections = sections) => {
    const cleanedSections = nextSections.map((s) => ({
      ...s,
      entries: s.entries.filter((e) => e.text.trim().length > 0),
    }));
    setSaveState("saving");
    try {
      const res = await api<{ savedAt: string }>(`/api/projects/${id}/brief`, {
        method: "PUT",
        json: { title: nextTitle.trim() || "Project Brief", sections: cleanedSections },
      });
      setSaveState("saved");
      setSavedAt(res.savedAt);
      if (manual) ok("Brief saved.");
      timer.current = setTimeout(() => {
        setSaveState((s) => (s === "saved" ? "idle" : s));
      }, 2500);
    } catch (e) {
      setSaveState("error");
      fail(e instanceof ClientApiError ? e.message : "Could not save the brief.");
    }
  };

  const touch = (next: BriefSection[], nextTitle = title) => {
    setSections(next);
    setSaveState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(false, nextTitle, next), 1600);
  };

  const stats = useMemo(() => briefStats(sections), [sections]);

  const reqTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of data?.requirements ?? []) {
      map.set(r.id, r.title);
    }
    return map;
  }, [data?.requirements]);

  const regenerate = async () => {
    setRegenBusy(true);
    try {
      await api(`/api/projects/${id}/analyze`, { method: "POST", json: {} });
      loaded.current = false;
      await reload();
      setConfirmRegen(false);
      ok("Regenerated. Your own entries were preserved.");
    } catch (e) {
      fail(e instanceof ClientApiError ? e.message : "Regeneration failed.");
    } finally {
      setRegenBusy(false);
    }
  };

  const buildMarkdown = () =>
    toMarkdown({
      title,
      version: data?.baselines?.[0]?.version ?? 1,
      status: data?.project.status ?? "draft",
      sections,
      projectName: data?.project.name ?? "",
      client: data?.project.client ?? "",
      deliverables: data?.deliverables ?? [],
      criteria: data?.criteria ?? [],
    });

  const exportMd = () => {
    const md = buildMarkdown();
    download(
      `${(data?.project.name ?? "brief").replace(/[^\w]+/g, "-").toLowerCase()}-brief.md`,
      md,
      "text/markdown",
    );
    ok("Markdown downloaded.");
  };

  const exportJson = () => {
    if (!data) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      project: data.project,
      brief: { title, sections },
      requirements: data.requirements,
      questions: data.questions,
      deliverables: data.deliverables,
      criteria: data.criteria,
      baselines: data.baselines,
    };
    download(
      `${(data.project.name || "project").replace(/[^\w]+/g, "-").toLowerCase()}-bundle.json`,
      JSON.stringify(payload, null, 2),
      "application/json",
    );
    ok("Project JSON downloaded.");
  };

  const copyMd = async () => {
    const md = buildMarkdown();
    const done = await copyText(md);
    if (done) ok("Brief copied as Markdown.");
    else fail("Clipboard unavailable in this browser.");
  };

  const insertSummaryAsSection = () => {
    if (!aiSummary.trim()) return;
    const key = uid("exec");
    const newSec: BriefSection = {
      id: key,
      key,
      title: "Executive Summary",
      optional: true,
      entries: [
        {
          id: uid("e"),
          text: aiSummary.trim(),
          source: "ai",
          requirementId: null,
        },
      ],
    };
    const next = [newSec, ...sections];
    touch(next);
    setSummaryDismissed(true);
    ok("Executive Summary inserted at the top of the brief.");
  };

  const scrollToSection = (secId: string) => {
    const el = document.getElementById(`brief-sec-${secId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-16 text-ink-3">
        <Spinner /> Opening the brief…
      </div>
    );
  }
  if (error || !data) {
    return <EmptyState title="Could not load the brief" body={error ?? ""} code="ERR" />;
  }

  if (!data.brief && sections.length === 0) {
    return (
      <EmptyState
        title="No brief generated yet"
        body="The brief is built from the analysis. Run the analysis once and sections will be populated from the evidence."
        code="00"
        action={
          <Link href={`/app/projects/${id}/evidence`}>
            <Button>Open Requirements</Button>
          </Link>
        }
      />
    );
  }

  const baseline = data.baselines[0];

  return (
    <div className="space-y-6">
      {node}

      {/* ---------- header ---------- */}
      <div className="no-print border-b border-rule pb-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="label text-ink-4">Project brief</span>
              <InfoTooltip label="Entries carry provenance: Client-said (traced to the request), AI (generated suggestion to verify), or Note (written or edited by you).">
                <button
                  type="button"
                  aria-label="About brief provenance"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-4 hover:bg-surface-2 hover:text-ink"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </InfoTooltip>
            </div>
            <p className="mt-1.5 max-w-2xl text-sm text-ink-3">
              Refine sections inline with auto-save, audit AI suggestions before baseline
              approval, or switch to Preview for Markdown &amp; PDF export.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <Badge tone={baseline ? "teal" : "neutral"}>
                {baseline ? `Baseline v${baseline.version}` : "Draft · no baseline"}
              </Badge>
              <Badge tone="lavender">{data.project.status}</Badge>
              <span className="mono text-[0.6875rem] text-ink-4">
                {savedAt
                  ? `saved ${new Date(savedAt).toUTCString().slice(17, 25)} UTC`
                  : "not saved yet"}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-medium ${
                  saveState === "error"
                    ? "bg-coral-soft text-coral"
                    : saveState === "saved"
                      ? "bg-teal-soft text-teal"
                      : saveState === "dirty"
                        ? "bg-amber-soft text-amber"
                        : "bg-surface-2 text-ink-3"
                }`}
              >
                {saveState === "saving"
                  ? "Saving…"
                  : saveState === "saved"
                    ? "Saved"
                    : saveState === "dirty"
                      ? "Unsaved changes"
                      : saveState === "error"
                        ? "Save failed"
                        : "Up to date"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Edit / Preview segmented switch */}
            <div className="inline-flex rounded-full border border-rule bg-surface p-1">
              <button
                type="button"
                onClick={() => setPreview(false)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  !preview ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
                }`}
              >
                <PenLine className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => setPreview(true)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  preview ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
            </div>

            <Button
              variant="outline"
              disabled={aiSummaryLoading}
              onClick={() => {
                setSummaryDismissed(false);
                void generateAiSummary("summarize");
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiSummaryLoading ? "Streaming…" : "AI Summary"}
            </Button>

            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button variant="outline" aria-label="Export and more actions">
                  <MoreHorizontal className="h-4 w-4" />
                  <span>Export</span>
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 w-52 rounded-2xl border border-rule bg-surface p-1.5 shadow-[var(--shadow-lg)]"
                >
                  <DropdownMenu.Item
                    onSelect={() => void copyMd()}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-2 outline-none hover:bg-surface-2 hover:text-ink"
                  >
                    <Copy className="h-3.5 w-3.5 text-ink-4" />
                    Copy as Markdown
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={() => exportMd()}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-2 outline-none hover:bg-surface-2 hover:text-ink"
                  >
                    <Download className="h-3.5 w-3.5 text-ink-4" />
                    Download .md file
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={() => exportJson()}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-2 outline-none hover:bg-surface-2 hover:text-ink"
                  >
                    <Download className="h-3.5 w-3.5 text-ink-4" />
                    Download .json bundle
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={() => handlePrint()}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-2 outline-none hover:bg-surface-2 hover:text-ink"
                  >
                    <Printer className="h-3.5 w-3.5 text-ink-4" />
                    Print / Save PDF
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="my-1 h-px bg-rule" />
                  <DropdownMenu.Item
                    onSelect={() => setConfirmRegen(true)}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-amber outline-none hover:bg-amber-soft"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Regenerate brief
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            <Button onClick={() => void save(true)} disabled={saveState === "saving"}>
              <Save className="h-3.5 w-3.5" />
              {saveState === "saving" ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>

        {/* 4-card interactive provenance KPI filter strip */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              {
                key: "all" as const,
                label: "All Entries",
                count: stats.total,
                sub: `${sections.length} sections`,
                icon: FileText,
                activeCls: "border-ink bg-surface shadow-[var(--shadow-sm)]",
                badgeCls: "bg-surface-2 text-ink",
              },
              {
                key: "client" as const,
                label: "Client-said",
                count: stats.client,
                sub: "Traced to request",
                icon: UserCheck,
                activeCls: "border-teal bg-teal-soft/50 shadow-[var(--shadow-sm)]",
                badgeCls: "bg-teal-soft text-teal",
              },
              {
                key: "ai" as const,
                label: "AI Suggested",
                count: stats.ai,
                sub: "Review & verify",
                icon: Bot,
                activeCls: "border-lavender bg-lavender-soft/50 shadow-[var(--shadow-sm)]",
                badgeCls: "bg-lavender-soft text-lavender",
              },
              {
                key: "user" as const,
                label: "Your Notes",
                count: stats.user,
                sub: "Authored by team",
                icon: PenLine,
                activeCls: "border-amber bg-amber-soft/50 shadow-[var(--shadow-sm)]",
                badgeCls: "bg-amber-soft text-amber",
              },
            ] as const
          ).map((card) => {
            const Icon = card.icon;
            const active = sourceFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => setSourceFilter(card.key)}
                className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                  active
                    ? card.activeCls
                    : "border-rule bg-surface hover:border-ink-4 hover:bg-surface-2/40"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink-3">
                    {card.label}
                  </span>
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-lg ${card.badgeCls}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="font-display text-2xl font-semibold text-ink">
                    {card.count}
                  </span>
                  <span className="text-xs text-ink-4">{card.sub}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Actionable Streaming AI Executive Summary */}
        {(aiSummary || aiSummaryLoading) && !summaryDismissed && (
          <div className="mt-5 rounded-2xl border border-teal/35 bg-teal-soft/25 p-5 shadow-[var(--shadow-sm)]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-teal" />
                <span className="label text-teal">AI Executive Summary</span>
                {aiSummaryLoading && <Spinner />}
              </div>
              {!aiSummaryLoading && aiSummary && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={async () => {
                      const done = await copyText(aiSummary);
                      if (done) ok("Summary copied.");
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </Button>
                  <Button onClick={insertSummaryAsSection}>
                    <Plus className="h-3.5 w-3.5" />
                    Insert into brief
                  </Button>
                  <button
                    type="button"
                    aria-label="Dismiss summary"
                    onClick={() => setSummaryDismissed(true)}
                    className="rounded-lg p-1.5 text-ink-3 hover:bg-surface hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
            <Markdown content={aiSummary || "Generating executive summary…"} />
          </div>
        )}
      </div>

      {/* ---------- document workspace ---------- */}
      <div className={preview ? "" : "flex flex-col gap-6 lg:flex-row lg:items-start"}>
        {/* Sticky section outline (Edit mode only) */}
        {!preview && (
          <aside className="no-print w-full shrink-0 rounded-2xl border border-rule bg-surface p-4 shadow-[var(--shadow-sm)] lg:sticky lg:top-6 lg:w-60">
            <div className="flex items-center justify-between">
              <span className="label text-ink-4">Outline</span>
              <span className="mono text-[0.6875rem] text-ink-4">
                {sections.length} sec
              </span>
            </div>
            <nav className="mt-3 space-y-1">
              {sections.map((sec, idx) => {
                const count =
                  sourceFilter === "all"
                    ? sec.entries.length
                    : sec.entries.filter((e) => e.source === sourceFilter).length;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => scrollToSection(sec.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                  >
                    <span className="truncate">
                      <span className="mr-1.5 font-mono text-[0.6875rem] text-ink-4">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      {sec.title || "Untitled"}
                    </span>
                    <span className="shrink-0 rounded-full bg-surface-2 px-1.5 py-0.5 font-mono text-[0.625rem] text-ink-4">
                      {count}
                    </span>
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => {
                const key = uid("sec");
                const next = [
                  ...sections,
                  {
                    id: key,
                    key,
                    title: "New section",
                    optional: true,
                    entries: [],
                  },
                ];
                touch(next);
              }}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-rule py-2 text-xs font-medium text-ink-3 transition-colors hover:border-ink-4 hover:text-ink"
            >
              <Plus className="h-3.5 w-3.5" />
              Add section
            </button>
          </aside>
        )}

        {/* Main document / section cards */}
        <div
          ref={printRef}
          className={`min-w-0 flex-1 ${preview ? "print-doc mx-auto max-w-3xl" : "space-y-5"}`}
        >
          {/* Document Title Block */}
          <div
            className={
              preview
                ? "mb-8"
                : "rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]"
            }
          >
            {preview ? (
              <h1 className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.03] tracking-[-0.02em]">
                {title}
              </h1>
            ) : (
              <>
                <h1 className="print-only font-display text-3xl font-semibold leading-tight tracking-[-0.02em] text-ink">
                  {title}
                </h1>
                <input
                  value={title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setTitle(nextTitle);
                    touch(sections, nextTitle);
                  }}
                  aria-label="Brief title"
                  className="no-print w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-semibold leading-[1.05] tracking-[-0.02em] text-ink transition-colors hover:border-rule focus:border-teal focus:outline-none"
                />
              </>
            )}
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.6875rem] uppercase tracking-[0.1em] text-ink-4">
              <span>{data.project.name}</span>
              <span>version {baseline?.version ?? 1}</span>
              <span>{data.project.status}</span>
              <span>
                baseline{" "}
                {baseline
                  ? `approved ${new Date(baseline.approvedAt).toISOString().slice(0, 10)}`
                  : "not approved"}
              </span>
            </div>
          </div>

          {sourceFilter !== "all" && !preview && (
            <div className="no-print flex items-center justify-between rounded-xl border border-rule bg-surface-2/60 px-4 py-2.5 text-xs text-ink-2">
              <span>
                Showing only{" "}
                <strong className="font-semibold text-ink">
                  {SOURCE_META[sourceFilter].label}
                </strong>{" "}
                entries across sections.
              </span>
              <button
                type="button"
                onClick={() => setSourceFilter("all")}
                className="font-semibold text-teal hover:underline"
              >
                Show all entries
              </button>
            </div>
          )}

          {sections.map((sec, si) => {
            const visibleEntries = sec.entries
              .map((entry, ei) => ({ entry, ei }))
              .filter(
                ({ entry }) => sourceFilter === "all" || entry.source === sourceFilter,
              );

            return (
              <section
                id={`brief-sec-${sec.id}`}
                key={sec.id}
                className={
                  preview
                    ? "print-break mb-10 border-t border-rule pt-5"
                    : "rounded-2xl border border-rule bg-surface p-6 shadow-[var(--shadow-sm)]"
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {preview ? (
                    <h2 className="font-display text-2xl text-ink">{sec.title}</h2>
                  ) : (
                    <>
                      <h2 className="print-only font-display text-2xl text-ink">
                        {sec.title}
                      </h2>
                      <div className="no-print flex min-w-0 flex-1 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-2 font-mono text-xs font-semibold text-ink-3">
                          {String(si + 1).padStart(2, "0")}
                        </span>
                        <input
                          value={sec.title}
                          aria-label="Section title"
                          onChange={(e) => {
                            const next = sections.map((s, i) =>
                              i === si ? { ...s, title: e.target.value } : s,
                            );
                            touch(next);
                          }}
                          className="min-w-[12ch] flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 font-display text-xl font-semibold text-ink transition-colors hover:border-rule focus:border-teal focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  {!preview && (
                    <div className="flex items-center gap-1 no-print">
                      <IconBtn
                        label="Move section up"
                        disabled={si === 0}
                        onClick={() => {
                          const next = [...sections];
                          [next[si - 1], next[si]] = [next[si], next[si - 1]];
                          touch(next);
                        }}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </IconBtn>
                      <IconBtn
                        label="Move section down"
                        disabled={si === sections.length - 1}
                        onClick={() => {
                          const next = [...sections];
                          [next[si + 1], next[si]] = [next[si], next[si + 1]];
                          touch(next);
                        }}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </IconBtn>
                      {sec.optional && (
                        <IconBtn
                          label="Delete section"
                          tone="danger"
                          onClick={() => touch(sections.filter((_, i) => i !== si))}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </IconBtn>
                      )}
                    </div>
                  )}
                </div>

                {visibleEntries.length === 0 ? (
                  <p className="mt-4 text-sm italic text-ink-4">
                    {sec.entries.length === 0
                      ? `No entries yet.${!preview ? " Add one below." : ""}`
                      : "No entries match the active provenance filter in this section."}
                  </p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {visibleEntries.map(({ entry, ei }) => {
                      const linkedReqTitle = entry.requirementId
                        ? reqTitleMap.get(entry.requirementId)
                        : null;
                      return (
                        <li
                          key={entry.id}
                          className={
                            preview
                              ? "grid grid-cols-[auto_1fr] gap-3"
                              : "rounded-xl border border-rule/80 bg-surface-2/35 p-3 transition-colors focus-within:border-teal/50 focus-within:bg-surface"
                          }
                        >
                          {preview ? (
                            <>
                              <span
                                className={`mt-1 inline-flex h-fit shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[0.5625rem] font-bold uppercase tracking-[0.1em] ${
                                  SOURCE_META[entry.source].className
                                }`}
                              >
                                {SOURCE_META[entry.source].label}
                              </span>
                              <div>
                                <Markdown content={entry.text} />
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="print-only grid grid-cols-[auto_1fr] gap-3">
                                <span
                                  className={`mt-1 inline-flex h-fit shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[0.5625rem] font-bold uppercase tracking-[0.1em] ${
                                    SOURCE_META[entry.source].className
                                  }`}
                                >
                                  {SOURCE_META[entry.source].label}
                                </span>
                                <div>
                                  <Markdown content={entry.text} />
                                </div>
                              </div>
                              <div className="no-print space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex h-fit shrink-0 items-center rounded-md border px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-[0.08em] ${
                                      SOURCE_META[entry.source].className
                                    }`}
                                    title={
                                      entry.source === "client"
                                        ? "Quoted from the original client request"
                                        : entry.source === "ai"
                                          ? "Generated by the analysis engine — not a client statement"
                                          : "Written or edited by you"
                                    }
                                  >
                                    {SOURCE_META[entry.source].label}
                                  </span>
                                  {linkedReqTitle && (
                                    <Link
                                      href={`/app/projects/${id}/evidence`}
                                      className="inline-flex items-center gap-1 rounded-full border border-rule bg-surface px-2 py-0.5 text-[0.6875rem] font-medium text-ink-3 hover:border-teal hover:text-teal"
                                    >
                                      <Link2 className="h-3 w-3 text-teal" />
                                      {linkedReqTitle}
                                    </Link>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 no-print">
                                  {entry.source === "ai" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = sections.map((s, i) =>
                                          i === si
                                            ? {
                                                ...s,
                                                entries: s.entries.map((en, j) =>
                                                  j === ei
                                                    ? { ...en, source: "user" as const }
                                                    : en,
                                                ),
                                              }
                                            : s,
                                        );
                                        touch(next);
                                        ok("Marked as verified note.");
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2 py-1 text-[0.6875rem] font-medium text-ink-3 transition-colors hover:border-teal hover:text-teal"
                                      title="Confirm this AI suggestion as verified"
                                    >
                                      <Check className="h-3 w-3" />
                                      Verify
                                    </button>
                                  )}
                                  <IconBtn
                                    label="Move entry up"
                                    disabled={ei === 0}
                                    onClick={() => {
                                      const next = sections.map((s, i) => {
                                        if (i !== si) return s;
                                        const en = [...s.entries];
                                        [en[ei - 1], en[ei]] = [en[ei], en[ei - 1]];
                                        return { ...s, entries: en };
                                      });
                                      touch(next);
                                    }}
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </IconBtn>
                                  <IconBtn
                                    label="Move entry down"
                                    disabled={ei === sec.entries.length - 1}
                                    onClick={() => {
                                      const next = sections.map((s, i) => {
                                        if (i !== si) return s;
                                        const en = [...s.entries];
                                        [en[ei + 1], en[ei]] = [en[ei], en[ei + 1]];
                                        return { ...s, entries: en };
                                      });
                                      touch(next);
                                    }}
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </IconBtn>
                                  <IconBtn
                                    label="Delete entry"
                                    tone="danger"
                                    onClick={() => {
                                      const next = sections.map((s, i) =>
                                        i === si
                                          ? {
                                              ...s,
                                              entries: s.entries.filter(
                                                (_, j) => j !== ei,
                                              ),
                                            }
                                          : s,
                                      );
                                      touch(next);
                                    }}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </IconBtn>
                                </div>
                              </div>

                              <textarea
                                rows={Math.max(2, Math.ceil(entry.text.length / 88))}
                                value={entry.text}
                                aria-label="Brief entry"
                                placeholder="Write a scope statement, constraint, or note…"
                                onChange={(e) => {
                                  const next = sections.map((s, i) =>
                                    i === si
                                      ? {
                                          ...s,
                                          entries: s.entries.map((en, j) =>
                                            j === ei
                                              ? {
                                                  ...en,
                                                  text: e.target.value,
                                                  source: "user" as const,
                                                }
                                              : en,
                                          ),
                                        }
                                      : s,
                                  );
                                  touch(next);
                                }}
                                className="w-full resize-none rounded-lg bg-transparent px-1 py-0.5 text-[0.9375rem] leading-relaxed text-ink focus:outline-none"
                              />
                              </div>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {!preview && (
                  <div className="mt-4 flex flex-wrap gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => {
                        const next = sections.map((s, i) =>
                          i === si
                            ? {
                                ...s,
                                entries: [
                                  ...s.entries,
                                  {
                                    id: uid("e"),
                                    text: "",
                                    source: "user" as const,
                                    requirementId: null,
                                  },
                                ],
                              }
                            : s,
                        );
                        setSections(next);
                        setSaveState("dirty");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:border-teal hover:text-teal"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add entry
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const key = uid("sec");
                        const next = [
                          ...sections.slice(0, si + 1),
                          {
                            id: key,
                            key,
                            title: "New section",
                            optional: true,
                            entries: [],
                          },
                          ...sections.slice(si + 1),
                        ];
                        touch(next);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink-3 transition-colors hover:border-ink-4 hover:text-ink"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add section below
                    </button>
                  </div>
                )}
              </section>
            );
          })}

          <div className="border-t border-rule pt-5 text-[0.6875rem] leading-relaxed text-ink-4 print-only">
            Generated by BriefReady. Items classified as unclear or missing are not agreed
            scope.
          </div>
        </div>
      </div>

      {!preview && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rule bg-surface p-5 no-print">
          <p className="max-w-lg text-xs leading-relaxed text-ink-3">
            Editing an entry converts it to a team note.{" "}
            <strong className="font-semibold text-ink">Client-said</strong> badges remain
            locked strictly to statements traced back to the original client request.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/app/projects/${id}/deliverables`}>
              <Button variant="outline">Review deliverables</Button>
            </Link>
            <Link href={`/app/projects/${id}/baseline`}>
              <Button>Approve baseline →</Button>
            </Link>
          </div>
        </div>
      )}

      {/* ---------- regenerate confirmation ---------- */}
      <DialogModal
        open={confirmRegen}
        onOpenChange={setConfirmRegen}
        title="Regenerate machine-written sections?"
        description="Your own notes and the original client request are never overwritten."
      >
        <ul className="space-y-2 text-sm text-ink-3">
          <li>• Entries you authored or edited stay intact.</li>
          <li>• Generated AI sections are rebuilt from the latest requirements analysis.</li>
          <li>• The original client intake brief remains untouched.</li>
        </ul>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmRegen(false)}>
            Keep current brief
          </Button>
          <Button onClick={() => void regenerate()} disabled={regenBusy}>
            {regenBusy ? "Regenerating…" : "Yes, regenerate"}
          </Button>
        </div>
      </DialogModal>
    </div>
  );
}

function IconBtn({
  children,
  label,
  onClick,
  disabled,
  tone = "default",
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rule bg-surface text-ink-3 transition-colors disabled:opacity-30 ${
        tone === "danger"
          ? "hover:border-coral/50 hover:text-coral"
          : "hover:border-ink-4 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
