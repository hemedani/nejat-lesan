"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { RoleNotice } from "@/components/system/RoleNotice";
import { useAuth } from "@/context/AuthContext";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import {
  ADMIN_TABS,
  ADMIN_TAB_LABELS,
  isAdminLevel,
  type AdminTab,
} from "@/utils/review-admin";
import { AdminArchiveTab } from "./AdminArchiveTab";
import { AdminCasesTab } from "./AdminCasesTab";
import { AdminListsTab } from "./AdminListsTab";
import { AdminNumberingTab } from "./AdminNumberingTab";
import { AdminUsersTab } from "./AdminUsersTab";

const parseTab = (raw: string | null): AdminTab =>
  ADMIN_TABS.includes(raw as AdminTab) ? (raw as AdminTab) : "users";

/**
 * FR-019/FR-020 superadmin surface host.
 *
 * The active tab lives in `?tab=` so a tab is linkable and survives reload;
 * every backend act behind these tabs is gated to Manager/Ghost, and this
 * component repeats the gate so a non-admin sees why the screen is empty.
 */
export function AdminView() {
  const { userLevel } = useAuth();
  const searchParams = useSearchParams();
  const tab = parseTab(searchParams?.get("tab") ?? null);

  if (!isAdminLevel(userLevel)) {
    return (
      <RoleNotice
        message={
          userLevel
            ? "دسترسی به مدیریت سامانه برای این نقش فعال نیست."
            : "برای مشاهده این بخش وارد حساب کاربری شوید."
        }
      />
    );
  }

  return (
    <div>
      <header className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-bold text-fg">مدیریت سامانه</h1>
          <p className="mt-1 text-xs text-fg-faint">
            تنظیمات و دسترسی‌های سوپرادمین
          </p>
        </div>
        <Link
          href={patrolManagerRoutes.adminHistory()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-hover px-3 py-2 text-xs font-semibold text-fg transition-colors hover:bg-surface-hover"
        >
          سوابق تغییرات
        </Link>
      </header>

      <nav
        aria-label="مدیریت سامانه"
        className="mb-4 flex flex-wrap items-center gap-2"
      >
        {ADMIN_TABS.map((key) => {
          const active = key === tab;
          return (
            <Link
              key={key}
              href={patrolManagerRoutes.admin(key)}
              aria-current={active ? "page" : undefined}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "border-brand-border bg-brand-soft text-brand-fg"
                  : "border-line bg-surface-sunken text-fg-muted hover:bg-surface-hover"
              }`}
            >
              {ADMIN_TAB_LABELS[key]}
            </Link>
          );
        })}
      </nav>

      {tab === "users" && <AdminUsersTab />}
      {tab === "lists" && <AdminListsTab />}
      {tab === "numbering" && <AdminNumberingTab />}
      {tab === "cases" && <AdminCasesTab />}
      {tab === "archive" && <AdminArchiveTab />}
    </div>
  );
}
