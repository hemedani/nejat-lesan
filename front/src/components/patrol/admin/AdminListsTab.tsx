"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";

import {
  fetchAdminLists,
  saveAdminListItem,
} from "@/app/actions/incident_report/admin";
import { Button } from "@/components/atoms/Button";
import { DarkModal } from "@/components/patrol/DarkModal";
import {
  EmptyState,
  Notice,
  PageSkeleton,
  RetryErrorBox,
  UnavailableNote,
} from "@/components/patrol/ui";
import { getPatrolErrorMessage } from "@/utils/api-response";
import {
  ADMIN_LIST_TITLES,
  listItemError,
  type AdminListItem,
  type AdminListKey,
} from "@/utils/review-admin";
import {
  ADMIN_CARD_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_TABLE_CLASS,
  ADMIN_TD_CLASS,
  ADMIN_TH_CLASS,
  AdminField,
} from "./shared";

const LIST_KEYS: AdminListKey[] = ["collision", "equipment", "vehicle"];

type ListForm = { _id?: string; label: string };

/**
 * FR-020 base-lists tab.
 *
 * `collision_type` is the canonical list («فهرست نهایی») and stays read-only.
 * Equipment and vehicle items support add/rename; the models carry only `name`,
 * so the active/inactive flag is an explicit unavailable notice rather than a
 * control that writes nowhere.
 */
export function AdminListsTab() {
  const [lists, setLists] = useState<Record<AdminListKey, AdminListItem[]>>({
    collision: [],
    equipment: [],
    vehicle: [],
  });
  const [listKey, setListKey] = useState<AdminListKey>("collision");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ListForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLists(await fetchAdminLists());
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const canonical = listKey === "collision";
  const items = lists[listKey] ?? [];

  const openEdit = (item?: AdminListItem) => {
    if (canonical) return;
    setFormError(null);
    setEditing({ _id: item?._id, label: item?.label ?? "" });
  };

  const closeModal = () => {
    if (saving) return;
    setEditing(null);
    setFormError(null);
  };

  const submit = async () => {
    if (!editing || saving || canonical) return;
    const label = editing.label.trim();
    const validation = listItemError({
      items,
      editingId: editing._id,
      label,
    });
    if (validation) {
      setFormError(validation);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await saveAdminListItem({
        list: listKey,
        ...(editing._id ? { _id: editing._id } : {}),
        label,
      });
      toast.success("فهرست پایه ذخیره شد.");
      setEditing(null);
      await load();
    } catch (cause) {
      setFormError(getPatrolErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageSkeleton blocks={[96, 260]} />;
  if (error) return <RetryErrorBox message={error} onRetry={() => void load()} />;

  return (
    <div className="space-y-3">
      <section className={ADMIN_CARD_CLASS}>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div className="w-full max-w-xs">
            <AdminField label="فهرست">
              <select
                value={listKey}
                onChange={(event) => {
                  setListKey(event.target.value as AdminListKey);
                  setEditing(null);
                  setFormError(null);
                }}
                className={ADMIN_INPUT_CLASS}
              >
                {LIST_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {ADMIN_LIST_TITLES[key]}
                  </option>
                ))}
              </select>
            </AdminField>
          </div>
          {!canonical && (
            <Button size="sm" onClick={() => openEdit()}>
              افزودن مقدار
            </Button>
          )}
        </div>

        {items.length ? (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className={ADMIN_TABLE_CLASS}>
              <thead className="bg-surface-sunken text-fg-muted">
                <tr>
                  <th className={ADMIN_TH_CLASS}>عنوان</th>
                  <th className={ADMIN_TH_CLASS}>وضعیت</th>
                  <th className={ADMIN_TH_CLASS}>عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((item) => (
                  <tr key={item._id}>
                    <td className={ADMIN_TD_CLASS}>{item.label || "—"}</td>
                    <td className={`${ADMIN_TD_CLASS} text-fg-faint`}>—</td>
                    <td className={ADMIN_TD_CLASS}>
                      {canonical ? (
                        <span className="text-fg-faint">فهرست نهایی</span>
                      ) : (
                        <Button
                          variant="neutral"
                          size="sm"
                          onClick={() => openEdit(item)}
                        >
                          ویرایش
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState message="مقداری در این فهرست ثبت نشده است." />
        )}

        {canonical && (
          <p className="mt-3 text-[11px] leading-6 text-fg-faint">
            فهرست نهایی انواع برخورد قابل تغییر نیست.
          </p>
        )}
      </section>

      <UnavailableNote>
        مدل داده فهرست‌های پایه فقط عنوان را نگه می‌دارد؛ فعال یا غیرفعال کردن
        مقدارها در این نسخه پشتیبانی نمی‌شود و عنوان‌ها قابل افزودن و ویرایش‌اند.
      </UnavailableNote>

      <DarkModal
        isOpen={Boolean(editing)}
        title={editing?._id ? "ویرایش مقدار" : "افزودن مقدار"}
        onClose={closeModal}
        footer={
          <>
            <Button variant="neutral" disabled={saving} onClick={closeModal}>
              انصراف
            </Button>
            <Button loading={saving} onClick={() => void submit()}>
              ذخیره مقدار
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3">
            <AdminField label={ADMIN_LIST_TITLES[listKey]}>
              <input
                type="text"
                value={editing.label}
                onChange={(event) =>
                  setEditing({ ...editing, label: event.target.value })
                }
                className={ADMIN_INPUT_CLASS}
              />
            </AdminField>
            {formError && <Notice tone="rose">{formError}</Notice>}
          </div>
        )}
      </DarkModal>
    </div>
  );
}
