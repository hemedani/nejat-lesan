"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { getOrganizations } from "@/app/actions/organization/getOrganizations";
import { countOrganizations } from "@/app/actions/organization/countOrganizations";
import { updateOrganization } from "@/app/actions/organization/updateOrganization";
import { removeOrganization } from "@/app/actions/organization/removeOrganization";
import { unwrapApiResponse, getPatrolErrorMessage } from "@/utils/api-response";
import { orgRoutes } from "@/utils/org-routes";
import { adminRecordRoutes } from "@/utils/admin-record-routes";
import { usePanelScope } from "@/components/system/PanelScopeProvider";
import type { OrganizationListItem } from "@/services/org-projections";
import { Button } from "@/components/atoms/Button";
import ToggleSwitch from "@/components/atoms/ToggleSwitch";
import { EmptyState, PageSkeleton, RetryErrorBox } from "@/components/patrol/ui";
import { OrgFilterSelect } from "@/components/org/OrgSelect";
import { DeleteModal } from "@/components/template/DeleteModal";

export function OrgIndexView() {
  const router = useRouter();
  const { selectOrg } = usePanelScope();
  const [orgs, setOrgs] = useState<OrganizationListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  // Delete flow — mirrors every other admin dashboard: a confirmation modal with
  // the "delete dependent documents too?" choice, instead of `window.confirm`.
  const [pendingDelete, setPendingDelete] = useState<OrganizationListItem | null>(null);
  const [hardCascade, setHardCascade] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = unwrapApiResponse<OrganizationListItem[]>(await getOrganizations());
      setOrgs(Array.isArray(data) ? data : []);
      const counted = unwrapApiResponse<{ qty: number }>(await countOrganizations());
      setTotalCount(counted?.qty || 0);
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orgs.filter((org) => {
      if (activeFilter === "active" && !org.is_active) return false;
      if (activeFilter === "inactive" && org.is_active) return false;
      if (!q) return true;
      return org.name?.toLowerCase().includes(q) || org.code?.toLowerCase().includes(q) || org.enName?.toLowerCase().includes(q);
    });
  }, [orgs, query, activeFilter]);

  const toggleActive = async (org: OrganizationListItem) => {
    const response = await updateOrganization({ set: { _id: org._id, is_active: !org.is_active } });
    if (response.success) {
      toast.success(org.is_active ? "سازمان غیرفعال شد." : "سازمان فعال شد.");
      await load();
    } else {
      toast.error(getPatrolErrorMessage(new Error((response.body as { message?: string } | undefined)?.message || "")));
    }
  };

  const closeDeleteModal = () => {
    if (isDeleting) return;
    setPendingDelete(null);
    setHardCascade(false);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      const response = await removeOrganization({
        set: { _id: pendingDelete._id, hardCascade },
      });
      if (response.success) {
        toast.success("سازمان حذف شد.");
        setPendingDelete(null);
        setHardCascade(false);
        await load();
      } else {
        const message = (response.body as { message?: string } | undefined)?.message || "";
        toast.error(getPatrolErrorMessage(new Error(message)));
      }
    } catch (cause) {
      toast.error(getPatrolErrorMessage(cause));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div>
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-brand-fg">مدیریت سازمان‌ها</p>
          <h1 className="mt-1 text-2xl font-bold text-fg">سازمان‌ها</h1>
          <p className="mt-2 text-sm text-fg-faint">سازمان‌ها را برای هر راه/شهرداری بسازید؛ از این‌جا وارد نمودار سازمانی و واحدهای آن شوید.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-line bg-surface-sunken px-3 py-1.5 text-xs text-fg-muted">
            {totalCount.toLocaleString("fa-IR")} سازمان
          </span>
          <Button onClick={() => router.push("/admin/org/new")}>+ افزودن سازمان</Button>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-line bg-surface/60 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <svg className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m20 20-3.5-3.5" /></svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو بر اساس نام یا کد..."
            className="w-full rounded-xl border border-line bg-surface-sunken py-2.5 pl-3 pr-10 text-sm text-fg outline-none transition-colors placeholder:text-fg-faint hover:border-line-strong focus:border-line-focus"
          />
        </div>
        <OrgFilterSelect
          value={activeFilter}
          onChange={setActiveFilter}
          options={[
            { value: "all", label: "همه" },
            { value: "active", label: "فعال" },
            { value: "inactive", label: "غیرفعال" },
          ]}
        />
      </div>

      {loading ? (
        <PageSkeleton blocks={[140, 140, 140]} />
      ) : error ? (
        <RetryErrorBox message={error} onRetry={() => void load()} />
      ) : filtered.length === 0 ? (
        <EmptyState message="سازمانی یافت نشد. اولین سازمان را برای یک جاده/آزادراه یا شهرداری ایجاد کنید." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((org) => (
            <div
              key={org._id}
              className="group flex flex-col rounded-2xl border border-line bg-surface/70 p-4 transition-colors duration-200 hover:border-line-focus hover:bg-surface-raised"
            >
              <button
                type="button"
                onClick={() => router.push(adminRecordRoutes.org(org._id))}
                className="flex flex-1 flex-col text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={`rounded-full border px-2.5 py-1 text-[11px] ${org.is_active ? "tint-success bg-tint-soft text-tint-fg border-tint-border" : "tint-danger bg-tint-soft text-tint-fg border-tint-border"}`}>
                    {org.is_active ? "فعال" : "غیرفعال"}
                  </span>
                  <span className="rounded-lg border border-line bg-surface-sunken px-2 py-0.5 font-mono text-[11px] text-fg-muted" dir="ltr">
                    {org.code}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-fg transition-colors duration-200 group-hover:text-brand-fg">{org.name}</h3>
                {org.enName && <p className="mt-0.5 text-xs text-fg-faint" dir="ltr">{org.enName}</p>}
                <p className="mt-3 line-clamp-2 text-xs leading-6 text-fg-muted">{org.description || "بدون توضیحات"}</p>
              </button>

              <div className="mt-4 space-y-2 border-t border-line pt-3 text-xs text-fg-muted">
                <div className="flex items-center justify-between">
                  <span>نوع سازمان</span>
                  <span className="text-fg">
                    {org.organization_type === "inter_city" ? "بین‌شهری" : "درون‌شهری"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>جاده/آزادراه</span>
                  <span className="text-fg">{org.road?.name || "—"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>سرپرست</span>
                  <span className="text-fg">{org.head ? `${org.head.first_name || ""} ${org.head.last_name || ""}`.trim() || "—" : "—"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>مرکز عملیاتی</span>
                  <span className="text-fg">
                    {org.location?.coordinates?.length === 2
                      ? `${Number(org.location.coordinates[1]).toLocaleString("fa-IR", { maximumFractionDigits: 3 })}، ${Number(org.location.coordinates[0]).toLocaleString("fa-IR", { maximumFractionDigits: 3 })}`
                      : "ثبت نشده"}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <div className="flex items-center gap-2">
                  <ToggleSwitch checked={!!org.is_active} onChange={() => void toggleActive(org)} />
                  <span className="text-[11px] text-fg-faint">فعال بودن</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      // Set the panel scope, then enter the panel. This is how
                      // Ghost/Manager browse across organizations: the org lives
                      // in `PanelScopeProvider`'s sessionStorage, not in the URL.
                      // The card itself now opens the detail page instead, so
                      // entering the panel is its own explicit action.
                      selectOrg(org._id);
                      router.push(orgRoutes.dashboard());
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-sunken px-2.5 py-1.5 text-xs font-medium text-fg transition-colors duration-200 hover:border-line-strong hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    ورود به پنل
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l-7 7 7 7" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHardCascade(false);
                      setPendingDelete(org);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-medium text-danger-fg transition-colors duration-200 hover:border-danger-border hover:bg-danger-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-danger/40"
                  >
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 13h8l1-13" />
                    </svg>
                    حذف
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <DeleteModal
        isVisible={pendingDelete !== null}
        onCancel={closeDeleteModal}
        onConfirm={() => void confirmDelete()}
        isProcessing={isDeleting}
        isHardCascade={hardCascade}
        onHardCascadeChange={setHardCascade}
        confirmLabel={isDeleting ? "در حال حذف..." : "حذف سازمان"}
        message={
          pendingDelete
            ? `سازمان «${pendingDelete.name}» حذف شود؟ این عمل قابل بازگشت نیست.`
            : ""
        }
        cascadeWarning={
          <div className="mb-5 rounded-xl border border-danger-border bg-danger-soft p-3 text-right text-xs leading-6 text-danger-fg">
            <p className="font-medium">
              هشدار: با انتخاب «بله»، همهٔ اسناد وابسته به این سازمان برای همیشه
              حذف می‌شوند.
            </p>
            <p className="mt-1">
              این شامل واحدهای سازمانی، کاربران، تصادفات، گزارش‌های رخداد و
              فرم‌های ثبت‌شدهٔ آن است. اگر می‌خواهید این داده‌ها بمانند، «خیر» را
              انتخاب کنید و به‌جای حذف، سازمان را غیرفعال کنید.
            </p>
          </div>
        }
      />
    </div>
  );
}
