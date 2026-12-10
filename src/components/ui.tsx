"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Dialog, Tooltip } from "radix-ui";
import { X } from "lucide-react";
import { toast } from "sonner";

/* ---------------- button ---------------- */

type Variant = "solid" | "outline" | "ghost" | "danger" | "quiet";

export function Button({
  variant = "solid",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl text-xs font-semibold tracking-tight px-4 py-2.5 transition-all duration-150 disabled:opacity-40 disabled:pointer-events-none";
  const variants: Record<Variant, string> = {
    solid:
      "bg-ink text-bg hover:-translate-y-px hover:shadow-[var(--shadow-sm)] active:translate-y-0",
    outline:
      "border border-rule-strong bg-surface text-ink hover:bg-surface-2",
    ghost: "text-ink-2 hover:text-ink hover:bg-surface-2",
    danger: "border border-coral/40 text-coral hover:bg-coral hover:text-bg",
    quiet: "text-ink-3 hover:text-ink underline underline-offset-4 decoration-rule px-1 py-1",
  };
  return <button className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

/* ---------------- badge ---------------- */

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: "neutral" | "teal" | "amber" | "coral" | "lavender" | "ink";
  className?: string;
}) {
  const tones = {
    neutral: "border-rule text-ink-3",
    teal: "border-teal/30 bg-teal-soft text-teal",
    amber: "border-amber/30 bg-amber-soft text-amber",
    coral: "border-coral/30 bg-coral-soft text-coral",
    lavender: "border-lavender/30 bg-lavender-soft text-lavender",
    ink: "border-ink/25 text-ink",
  } as const;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.08em] ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/* ---------------- field ---------------- */

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="label block text-ink-3"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-coral">{error}</p>
      ) : hint ? (
        <p className="text-xs text-ink-4">{hint}</p>
      ) : null}
    </div>
  );
}

export const inputClass =
  "w-full rounded-xl border border-rule bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 focus:border-teal focus:bg-surface focus:outline-none transition-colors";

export const textareaClass =
  "w-full rounded-xl border border-rule bg-surface-2 px-3.5 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-4 focus:border-teal focus:bg-surface focus:outline-none transition-colors resize-y";

/* ---------------- states ---------------- */

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      aria-hidden
    />
  );
}

export function EmptyState({
  title,
  body,
  action,
  code,
}: {
  title: string;
  body: string;
  action?: ReactNode;
  code?: string;
}) {
  return (
    <div className="relative border border-dashed border-rule px-6 py-14 text-center">
      {code && (
        <div className="label absolute left-4 top-4 text-ink-4">{code}</div>
      )}
      <h3 className="font-display text-xl text-ink">{title}</h3>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-3">{body}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

export function useToast() {
  return {
    node: null,
    ok: (m: string) => {
      toast.success(m);
    },
    error: (m: string) => {
      toast.error(m);
    },
    promise: toast.promise,
  };
}

/* ---------------- radix-ui primitives ---------------- */

export function DialogModal({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  size?: "md" | "lg";
  children: ReactNode;
}) {
  const widthCls = size === "lg" ? "w-[min(94vw,42rem)]" : "w-[min(92vw,32rem)]";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content
          className={`fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] ${widthCls} -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-rule bg-surface shadow-[var(--shadow-lg)] focus:outline-none`}
        >
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-rule/70 px-6 pb-4 pt-5">
            <div className="min-w-0">
              <Dialog.Title className="font-display text-xl text-ink">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-sm leading-relaxed text-ink-3">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label="Close dialog"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-4 transition hover:bg-surface-2 hover:text-ink"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function InfoTooltip({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className="z-50 max-w-xs rounded-lg border border-rule bg-ink px-2.5 py-1.5 text-xs text-bg shadow-[var(--shadow-md)]"
        >
          {label}
          <Tooltip.Arrow className="fill-ink" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/* ---------------- misc ---------------- */

export function Kicker({ children }: { children: ReactNode }) {
  return (
    <div className="label flex items-center gap-3 text-ink-4">
      <span className="h-px w-8 bg-rule-strong" />
      {children}
    </div>
  );
}

export function Stat({
  value,
  label,
  tone = "ink",
}: {
  value: ReactNode;
  label: string;
  tone?: "ink" | "teal" | "amber" | "coral" | "lavender";
}) {
  const tones = {
    ink: "text-ink",
    teal: "text-teal",
    amber: "text-amber",
    coral: "text-coral",
    lavender: "text-lavender",
  } as const;
  return (
    <div>
      <div className={`font-display text-3xl leading-none ${tones[tone]}`}>
        {value}
      </div>
      <div className="label mt-2 text-ink-4">{label}</div>
    </div>
  );
}
