"use client";

export class ClientApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail?: unknown,
  ) {
    super(message);
  }
}

/** Typed client-side fetch wrapper. Throws ClientApiError on failure. */
export async function api<T = unknown>(
  path: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  const opts: RequestInit = {
    method: init?.method ?? (init?.json !== undefined ? "POST" : "GET"),
    headers: init?.json !== undefined ? { "content-type": "application/json" } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    ...init,
  };
  const res = await fetch(path, opts);
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const payload = data as { error?: string; message?: string; detail?: unknown } | null;
    const msg =
      payload?.error ??
      payload?.message ??
      (res.status === 401
        ? "Your session has expired. Please sign in again."
        : "The request could not be completed.");
    throw new ClientApiError(res.status, msg, payload?.detail);
  }
  return data as T;
}

export function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const CLASS_META = {
  confirmed: {
    label: "Confirmed",
    badge: "Client said",
    className: "bg-teal-soft text-teal border-teal/30",
  },
  unclear: {
    label: "Unclear",
    badge: "To be confirmed",
    className: "bg-amber-soft text-amber border-amber/30",
  },
  missing: {
    label: "Missing",
    badge: "Not in the request",
    className: "bg-coral-soft text-coral border-coral/30",
  },
} as const;

export const PRIORITY_META = {
  critical: { label: "Critical", className: "text-coral" },
  high: { label: "High", className: "text-amber" },
  medium: { label: "Medium", className: "text-ink-3" },
  low: { label: "Low", className: "text-ink-4" },
} as const;

export const DELIVERABLE_STATUS = {
  not_started: { label: "Not started", className: "text-ink-3" },
  in_progress: { label: "In progress", className: "text-lavender" },
  completed: { label: "Completed", className: "text-teal" },
  needs_clarification: { label: "Needs clarification", className: "text-coral" },
} as const;

export const SCOPE_META = {
  included: {
    label: "Already included",
    className: "bg-teal-soft text-teal border-teal/30",
    mark: "=",
  },
  modified: {
    label: "Modification to existing scope",
    className: "bg-amber-soft text-amber border-amber/30",
    mark: "~",
  },
  new: {
    label: "Potential new scope",
    className: "bg-coral-soft text-coral border-coral/30",
    mark: "+",
  },
  unclear: {
    label: "Needs clarification",
    className: "bg-lavender-soft text-lavender border-lavender/30",
    mark: "?",
  },
} as const;
