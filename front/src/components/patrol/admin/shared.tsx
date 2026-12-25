"use client";

import type { ReactNode } from "react";

/**
 * Shared styling atoms for the superadmin surface.
 *
 * Tokens only (`border-line`, `bg-surface`, `text-fg*`) so the admin screens
 * follow `data-theme` like the rest of the patrol console.
 */

export const ADMIN_CARD_CLASS =
  "rounded-2xl border border-line bg-surface/75 p-4";

export const ADMIN_INPUT_CLASS =
  "w-full rounded-xl border border-line bg-surface-sunken px-3 py-2.5 text-sm text-fg placeholder:text-fg-faint focus:border-line-focus focus:outline-none";

export const ADMIN_LABEL_CLASS = "mb-1.5 block text-xs text-fg-muted";

export const ADMIN_TABLE_CLASS = "w-full text-right text-xs";

export const ADMIN_TH_CLASS = "px-3 py-2 font-medium";

export const ADMIN_TD_CLASS = "px-3 py-2 text-fg";

export function AdminField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className={ADMIN_LABEL_CLASS}>{label}</span>
      {children}
    </label>
  );
}
