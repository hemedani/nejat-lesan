"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";

import {
  fetchAdminUsers,
  saveAdminUser,
} from "@/app/actions/incident_report/admin";
import { Button } from "@/components/atoms/Button";
import { DarkModal } from "@/components/patrol/DarkModal";
import {
  EmptyState,
  Notice,
  PageSkeleton,
  RetryErrorBox,
} from "@/components/patrol/ui";
import { getPatrolErrorMessage } from "@/utils/api-response";
import {
  ADMIN_ROLE_LEVELS,
  adminRoleLabel,
  userEditError,
  type AdminUser,
} from "@/utils/review-admin";
import {
  ADMIN_CARD_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_TABLE_CLASS,
  ADMIN_TD_CLASS,
  ADMIN_TH_CLASS,
  AdminField,
} from "./shared";

type UserForm = {
  _id: string;
  first_name: string;
  last_name: string;
  level: string;
  is_active: boolean;
};

/**
 * FR-020 users & roles tab.
 *
 * Edits the existing Manager/Ghost accounts only: creating a full user needs
 * mandatory fields (mobile, e-mail, password, …) that live in the admin panel,
 * so that path is pointed at rather than half-built here.
 */
export function AdminUsersTab() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<UserForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setUsers(await fetchAdminUsers());
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openEdit = (user: AdminUser) => {
    setFormError(null);
    setEditing({
      _id: user._id,
      first_name: user.first_name ?? "",
      last_name: user.last_name ?? "",
      level: user.level,
      is_active: user.is_active !== false,
    });
  };

  const closeModal = () => {
    if (saving) return;
    setEditing(null);
    setFormError(null);
  };

  const submit = async () => {
    if (!editing || saving) return;
    const next = {
      first_name: editing.first_name.trim(),
      last_name: editing.last_name.trim(),
      level: editing.level,
      is_active: editing.is_active,
    };
    const validation = userEditError({
      users,
      editingId: editing._id,
      next,
    });
    if (validation) {
      setFormError(validation);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await saveAdminUser({ _id: editing._id, ...next });
      toast.success("تنظیمات کاربر ذخیره شد.");
      setEditing(null);
      await load();
    } catch (cause) {
      setFormError(getPatrolErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageSkeleton blocks={[96, 240]} />;
  if (error) return <RetryErrorBox message={error} onRetry={() => void load()} />;

  return (
    <div className="space-y-3">
      <section className={ADMIN_CARD_CLASS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">کاربران و نقش‌ها</h2>
          <span className="text-xs text-fg-faint">
            {users.length.toLocaleString("fa-IR")} کاربر
          </span>
        </div>

        {users.length ? (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className={ADMIN_TABLE_CLASS}>
              <thead className="bg-surface-sunken text-fg-muted">
                <tr>
                  <th className={ADMIN_TH_CLASS}>نام</th>
                  <th className={ADMIN_TH_CLASS}>نقش</th>
                  <th className={ADMIN_TH_CLASS}>وضعیت</th>
                  <th className={ADMIN_TH_CLASS}>عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((user) => (
                  <tr key={user._id}>
                    <td className={ADMIN_TD_CLASS}>
                      {[user.first_name, user.last_name]
                        .filter(Boolean)
                        .join(" ") || "—"}
                    </td>
                    <td className={`${ADMIN_TD_CLASS} text-fg-muted`}>
                      {adminRoleLabel(user.level)}
                    </td>
                    <td className={ADMIN_TD_CLASS}>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] ${
                          user.is_active !== false
                            ? "tint-emerald border-tint-border bg-tint-soft text-tint-fg"
                            : "border-line bg-surface-sunken text-fg-muted"
                        }`}
                      >
                        {user.is_active !== false ? "فعال" : "غیرفعال"}
                      </span>
                    </td>
                    <td className={ADMIN_TD_CLASS}>
                      <Button
                        variant="neutral"
                        size="sm"
                        onClick={() => openEdit(user)}
                      >
                        ویرایش
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState message="کاربری با دسترسی مدیریت یافت نشد." />
        )}

        <p className="mt-3 text-[11px] leading-6 text-fg-faint">
          ایجاد کاربر جدید همراه با شماره تماس، ایمیل و گذرواژه در پنل مدیریت
          انجام می‌شود؛ این بخش حساب‌های مدیر سامانه و دسترسی کامل را ویرایش
          می‌کند.
        </p>
      </section>

      <DarkModal
        isOpen={Boolean(editing)}
        title="ویرایش کاربر"
        onClose={closeModal}
        footer={
          <>
            <Button variant="neutral" disabled={saving} onClick={closeModal}>
              انصراف
            </Button>
            <Button loading={saving} onClick={() => void submit()}>
              ذخیره کاربر
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3">
            <AdminField label="نام">
              <input
                type="text"
                value={editing.first_name}
                onChange={(event) =>
                  setEditing({ ...editing, first_name: event.target.value })
                }
                className={ADMIN_INPUT_CLASS}
              />
            </AdminField>
            <AdminField label="نام خانوادگی">
              <input
                type="text"
                value={editing.last_name}
                onChange={(event) =>
                  setEditing({ ...editing, last_name: event.target.value })
                }
                className={ADMIN_INPUT_CLASS}
              />
            </AdminField>
            <AdminField label="نقش">
              <select
                value={editing.level}
                onChange={(event) =>
                  setEditing({ ...editing, level: event.target.value })
                }
                className={ADMIN_INPUT_CLASS}
              >
                {ADMIN_ROLE_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {adminRoleLabel(level)}
                  </option>
                ))}
              </select>
            </AdminField>
            <label className="flex items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                checked={editing.is_active}
                onChange={(event) =>
                  setEditing({ ...editing, is_active: event.target.checked })
                }
              />
              <span>کاربر فعال</span>
            </label>
            {formError && <Notice tone="rose">{formError}</Notice>}
          </div>
        )}
      </DarkModal>
    </div>
  );
}
