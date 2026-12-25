"use client";

import Link from "next/link";
import type { KeyboardEvent, MouseEvent } from "react";

import { FormIcon } from "@/components/org/forms/FormIcon";
import {
  formatDate,
  fullName,
  reportSourceTone,
} from "@/components/patrol/ReportList";
import { StatusBadge } from "@/components/patrol/StatusBadge";
import type { OversightRow } from "@/services/report-sources";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { reportDetailHref } from "@/utils/report-routes";

const cell = "px-4 py-4";

const reportLabel = (row: OversightRow): string =>
  row.report_id || (row.serial ? `#${row.serial}` : `#${row._id.slice(-6)}`);

const when = (value?: string): string => (value ? formatDate(value) : "—");

const reportTypeLabel = (row: OversightRow): string =>
  row.group_title ?? (row.source === "accident" ? "تصادف" : "فرم");

const detailHref = (row: OversightRow): string =>
  reportDetailHref(patrolManagerRoutes.root(), row._id, row.source);

function TypeDetail({ row }: { row: OversightRow }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] ${reportSourceTone(row.source)}`}
      >
        <FormIcon name={row.group_icon} size={11} />
        {reportTypeLabel(row)}
      </span>
      {row.incident_severity?.name && (
        <span className="tint-cyan rounded-full border border-tint-border bg-tint-soft px-2 py-0.5 text-[10px] text-tint-fg">
          شدت: {row.incident_severity.name}
        </span>
      )}
    </div>
  );
}

function OfficerDetail({ row }: { row: OversightRow }) {
  return (
    <div>
      <p>{fullName(row.officer)}</p>
      <p className="text-xs text-fg-faint" dir="ltr">
        {row.officer?.personnel_code ?? "—"}
      </p>
      <p className="text-xs text-fg-faint">{row.patrol_unit?.name ?? "—"}</p>
    </div>
  );
}

function ReportLinks({ row }: { row: OversightRow }) {
  const label = reportLabel(row);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Link
        href={detailHref(row)}
        className="font-semibold text-brand-fg hover:underline focus:outline-none focus:ring-2 focus:ring-brand/50"
      >
        {label}
      </Link>
      <Link
        href={detailHref(row)}
        aria-label={`مشاهده گزارش ${label}`}
        className="whitespace-nowrap rounded text-xs text-brand-fg hover:underline focus:outline-none focus:ring-2 focus:ring-brand/50"
      >
        مشاهده
      </Link>
    </div>
  );
}

const isInteractiveTarget = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  target.closest("a,button,input,select,textarea") !== null;

export function ReviewQueueTable({
  rows,
  selectedId,
  onSelect,
  onOpen,
}: {
  rows: OversightRow[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  onOpen?: (row: OversightRow) => void;
}) {
  const handleRowClick = (row: OversightRow, event: MouseEvent<HTMLElement>) => {
    if (isInteractiveTarget(event.target)) return;
    onSelect?.(row._id);
  };

  const handleRowDoubleClick = (
    row: OversightRow,
    event: MouseEvent<HTMLElement>,
  ) => {
    if (isInteractiveTarget(event.target)) return;
    onOpen?.(row);
  };

  const handleRowKeyDown = (
    row: OversightRow,
    event: KeyboardEvent<HTMLElement>,
  ) => {
    if (isInteractiveTarget(event.target)) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onSelect?.(row._id);
    if (event.key === "Enter") onOpen?.(row);
  };

  const rowClass = (row: OversightRow): string =>
    `cursor-pointer outline-none transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${
      selectedId === row._id
        ? "bg-tint-soft text-fg"
        : "text-fg-muted hover:bg-surface-sunken"
    }`;

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface/65">
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-right text-sm">
          <thead className="border-b border-line bg-surface-sunken text-xs text-fg-faint">
            <tr>
              {[
                "گزارش",
                "نوع گزارش",
                "زمان وقوع",
                "زمان ارسال",
                "مأمور گشت",
                "وضعیت بررسی",
              ].map((heading) => (
                <th
                  key={heading}
                  scope="col"
                  className={`${cell} whitespace-nowrap font-medium`}
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr
                key={row._id}
                data-row-id={row._id}
                tabIndex={0}
                aria-selected={selectedId === row._id}
                onClick={(event) => handleRowClick(row, event)}
                onDoubleClick={(event) => handleRowDoubleClick(row, event)}
                onKeyDown={(event) => handleRowKeyDown(row, event)}
                className={rowClass(row)}
              >
                <td className={cell}>
                  <ReportLinks row={row} />
                </td>
                <td className={cell}>
                  <TypeDetail row={row} />
                </td>
                <td className={`${cell} whitespace-nowrap`}>
                  {when(row.occurred_at ?? row.sort_at)}
                </td>
                <td className={`${cell} whitespace-nowrap`}>
                  {when(row.reported_at)}
                </td>
                <td className={`${cell} whitespace-nowrap`}>
                  <OfficerDetail row={row} />
                </td>
                <td className={cell}>
                  <StatusBadge kind="review" value={row.review_status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="divide-y divide-line md:hidden">
        {rows.map((row) => (
          <article
            key={row._id}
            data-row-id={row._id}
            data-selected={selectedId === row._id ? "true" : undefined}
            tabIndex={0}
            onClick={(event) => handleRowClick(row, event)}
            onDoubleClick={(event) => handleRowDoubleClick(row, event)}
            onKeyDown={(event) => handleRowKeyDown(row, event)}
            className={`space-y-3 p-4 ${rowClass(row)}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <ReportLinks row={row} />
                <div className="mt-2">
                  <TypeDetail row={row} />
                </div>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-fg-faint">زمان وقوع</dt>
                <dd className="mt-1 text-fg-muted">
                  {when(row.occurred_at ?? row.sort_at)}
                </dd>
              </div>
              <div>
                <dt className="text-fg-faint">زمان ارسال</dt>
                <dd className="mt-1 text-fg-muted">{when(row.reported_at)}</dd>
              </div>
              <div>
                <dt className="text-fg-faint">مأمور گشت</dt>
                <dd className="mt-1 text-fg-muted">
                  <OfficerDetail row={row} />
                </dd>
              </div>
              <div>
                <dt className="text-fg-faint">وضعیت بررسی</dt>
                <dd className="mt-1">
                  <StatusBadge kind="review" value={row.review_status} />
                </dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
    </div>
  );
}
