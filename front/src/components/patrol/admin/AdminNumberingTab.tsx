"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

import {
  fetchAdminNumbering,
  saveAdminNumbering,
} from "@/app/actions/incident_report/admin";
import { Button } from "@/components/atoms/Button";
import {
  Notice,
  PageSkeleton,
  RetryErrorBox,
} from "@/components/patrol/ui";
import { getPatrolErrorMessage } from "@/utils/api-response";
import {
  normalizeAdminNumbering,
  numberingChanges,
  toPersianDigits,
  type AdminNumbering,
} from "@/utils/review-admin";
import {
  ADMIN_CARD_CLASS,
  ADMIN_INPUT_CLASS,
  AdminField,
} from "./shared";

type NumberingForm = {
  damage: string;
  crash: string;
  defect: string;
  next: string;
};

const toForm = (numbering: AdminNumbering): NumberingForm => ({
  damage: numbering.damage,
  crash: numbering.crash,
  defect: numbering.defect,
  next: String(numbering.next),
});

const FIELDS: Array<{
  key: keyof NumberingForm;
  label: string;
}> = [
  { key: "damage", label: "پیشوند تصادف با آسیب" },
  { key: "crash", label: "پیشوند تصادف بدون آسیب" },
  { key: "defect", label: "پیشوند خرابی تجهیزات" },
  { key: "next", label: "شماره ترتیبی بعدی" },
];

/**
 * FR-020 numbering template tab (VR-018).
 *
 * No settings model exists: the template is folded from the audit stream, so
 * every save is itself an audit event. The preview mirrors the backend's
 * `numberingChanges` labels.
 */
export function AdminNumberingTab() {
  const [saved, setSaved] = useState<AdminNumbering | null>(null);
  const [form, setForm] = useState<NumberingForm>({
    damage: "",
    crash: "",
    defect: "",
    next: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const numbering = await fetchAdminNumbering();
      setSaved(numbering);
      setForm(toForm(numbering));
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const parsed = useMemo(
    () => normalizeAdminNumbering({ ...form }),
    [form],
  );
  const changes = useMemo(
    () =>
      saved && parsed.numbering
        ? numberingChanges(saved, parsed.numbering)
        : [],
    [saved, parsed],
  );
  const dirty = changes.length > 0;

  const submit = async () => {
    if (saving) return;
    if (parsed.error || !parsed.numbering) {
      setFormError(parsed.error ?? "قالب شماره‌گذاری معتبر نیست.");
      return;
    }
    if (!dirty) {
      setFormError("هیچ تغییری در قالب شماره‌گذاری وجود ندارد.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const numbering = await saveAdminNumbering({
        damage: parsed.numbering.damage,
        crash: parsed.numbering.crash,
        defect: parsed.numbering.defect,
        next: String(parsed.numbering.next),
      });
      setSaved(numbering);
      setForm(toForm(numbering));
      toast.success("قالب شماره‌گذاری ذخیره شد.");
    } catch (cause) {
      setFormError(getPatrolErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageSkeleton blocks={[140, 120]} />;
  if (error) return <RetryErrorBox message={error} onRetry={() => void load()} />;

  return (
    <section className={ADMIN_CARD_CLASS}>
      <h2 className="mb-3 text-sm font-semibold text-fg">
        قالب شماره گزارش
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {FIELDS.map((field) => (
          <AdminField key={field.key} label={field.label}>
            <input
              type="text"
              dir="ltr"
              inputMode="numeric"
              value={form[field.key]}
              onChange={(event) => {
                setForm((current) => ({
                  ...current,
                  [field.key]: event.target.value,
                }));
                setFormError(null);
              }}
              className={`${ADMIN_INPUT_CLASS} text-left`}
            />
          </AdminField>
        ))}
      </div>

      <p className="mt-3 text-[11px] leading-6 text-fg-faint">
        این قالب برای پیشنهاد شماره در اصلاح استثنایی پرونده استفاده می‌شود.
      </p>

      {dirty && (
        <ul className="mt-3 space-y-1 rounded-xl border border-line bg-surface-sunken p-3 text-xs text-fg-muted">
          {changes.map((change) => (
            <li key={change.path}>
              {change.path}: {change.before} ← {change.after}
            </li>
          ))}
        </ul>
      )}

      {parsed.error && <div className="mt-3"><Notice tone="rose">{parsed.error}</Notice></div>}
      {formError && <div className="mt-3"><Notice tone="rose">{formError}</Notice></div>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-fg-faint">
          {saved
            ? `شماره بعدی فعلی: ${toPersianDigits(saved.next)}`
            : ""}
        </span>
        <Button
          size="sm"
          loading={saving}
          disabled={!dirty || Boolean(parsed.error)}
          onClick={() => void submit()}
        >
          ذخیره تنظیمات
        </Button>
      </div>
    </section>
  );
}
