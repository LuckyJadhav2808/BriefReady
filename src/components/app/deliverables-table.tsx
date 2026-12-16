"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import { Link2, Pencil, Trash2 } from "lucide-react";
import { DELIVERABLE_STATUS } from "@/lib/client";
import { Badge } from "@/components/ui";
import type { AcceptanceCriterion, Deliverable, Requirement } from "@/db/schema";

export type DeliverableRow = Deliverable & { requirement: Requirement | null };

const STATUSES = Object.keys(DELIVERABLE_STATUS) as (keyof typeof DELIVERABLE_STATUS)[];
const PRIORITY_TONE = {
  critical: "coral",
  high: "amber",
  medium: "lavender",
  low: "neutral",
} as const;

interface DeliverablesTableProps {
  projectId: string;
  visible: DeliverableRow[];
  criteriaMap: Map<string, AcceptanceCriterion[]>;
  busy: boolean;
  confirmDeleteId: string | null;
  onPatchStatus: (id: string, status: string) => void;
  onEdit: (id: string) => void;
  onConfirmDelete: (id: string | null) => void;
  onRemove: (id: string) => void;
}

export function DeliverablesTable({
  projectId,
  visible,
  criteriaMap,
  busy,
  confirmDeleteId,
  onPatchStatus,
  onEdit,
  onConfirmDelete,
  onRemove,
}: DeliverablesTableProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const columnHelper = createColumnHelper<DeliverableRow>();

  const columns = useMemo(
    () => [
      columnHelper.accessor("title", {
        header: "Deliverable",
        cell: (info) => {
          const d = info.row.original;
          return (
            <div className="min-w-0">
              <div className="font-display text-base font-medium text-ink">{d.title}</div>
              {d.description && (
                <p className="mt-0.5 line-clamp-1 text-xs text-ink-3">{d.description}</p>
              )}
              {d.requirement && (
                <Link
                  href={`/app/projects/${projectId}/evidence`}
                  className="mt-1 inline-flex items-center gap-1 text-[0.6875rem] font-medium text-teal hover:underline"
                >
                  <Link2 className="h-3 w-3" />
                  {d.requirement.title}
                </Link>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor("priority", {
        header: "Priority",
        cell: (info) => {
          const p = info.getValue();
          return (
            <Badge tone={PRIORITY_TONE[p as keyof typeof PRIORITY_TONE] ?? "neutral"}>
              {p}
            </Badge>
          );
        },
      }),
      columnHelper.accessor("status", {
        header: "Status",
        cell: (info) => {
          const d = info.row.original;
          return (
            <select
              aria-label="Status"
              value={d.status}
              disabled={busy}
              onChange={(e) => onPatchStatus(d.id, e.target.value)}
              className="rounded-lg border border-rule bg-surface px-2.5 py-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-2 focus:border-teal focus:outline-none"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {DELIVERABLE_STATUS[s].label}
                </option>
              ))}
            </select>
          );
        },
      }),
      columnHelper.display({
        id: "criteria",
        header: "Criteria",
        cell: (info) => {
          const crit = criteriaMap.get(info.row.original.id) ?? [];
          const met = crit.filter((c) => c.done).length;
          return (
            <span className="mono text-xs text-ink-3">
              {met}/{crit.length}
            </span>
          );
        },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy, criteriaMap, projectId],
  );

  const table = useReactTable({
    data: visible,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="overflow-x-auto rounded-2xl border border-rule bg-surface shadow-[var(--shadow-sm)]">
      <table className="w-full border-collapse text-left">
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-b border-rule bg-surface-2/70">
              {hg.headers.map((header) => (
                <th
                  key={header.id}
                  onClick={header.column.getToggleSortingHandler()}
                  className={`label px-4 py-3 text-ink-4 ${
                    header.column.getCanSort()
                      ? "cursor-pointer select-none hover:text-ink"
                      : ""
                  }`}
                >
                  {flexRender(header.column.columnDef.header, header.getContext())}
                  {header.column.getIsSorted() === "asc"
                    ? " ↑"
                    : header.column.getIsSorted() === "desc"
                      ? " ↓"
                      : ""}
                </th>
              ))}
              <th className="label px-4 py-3 text-right text-ink-4 no-print">
                Actions
              </th>
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => {
            const d = row.original;
            const isConfirmingDel = confirmDeleteId === d.id;
            return (
              <tr
                key={d.id}
                className="border-b border-rule last:border-b-0 hover:bg-surface-2/40"
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-3.5 align-top">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
                <td className="px-4 py-3.5 text-right align-top no-print">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEdit(d.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-ink-4 hover:text-ink"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    {isConfirmingDel ? (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-coral/40 bg-coral-soft/60 px-2 py-1">
                        <button
                          type="button"
                          onClick={() => onRemove(d.id)}
                          disabled={busy}
                          className="text-xs font-semibold text-coral hover:underline"
                        >
                          Confirm
                        </button>
                        <span className="text-ink-4">/</span>
                        <button
                          type="button"
                          onClick={() => onConfirmDelete(null)}
                          className="text-xs text-ink-3 hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label="Delete deliverable"
                        onClick={() => onConfirmDelete(d.id)}
                        disabled={busy}
                        className="inline-flex items-center justify-center rounded-lg border border-rule bg-surface p-1.5 text-ink-3 hover:border-coral/50 hover:text-coral disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
