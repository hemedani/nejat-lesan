"use client";

import { Button } from "@/components/atoms/Button";
import MyInput from "@/components/atoms/MyInput";
import { Notice } from "@/components/patrol/ui";
import { normalizeNumberText } from "@/utils/review-edit";
import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";

const OFFICE_LOCK_MESSAGE =
  "ویرایش مستندات گزارش پس از تکمیل امکان‌پذیر نیست";

export function OfficeEditor({
  source,
  draft,
  canEdit,
  onChange,
  dirty = false,
  saving = false,
  onSave,
}: {
  source: ReportSource;
  draft: ReportDetailDoc;
  canEdit: boolean;
  onChange: (updater: (draft: ReportDetailDoc) => ReportDetailDoc) => void;
  dirty?: boolean;
  saving?: boolean;
  onSave?: () => void;
}) {
  const setField = (patch: Partial<ReportDetailDoc>) => {
    onChange((current) => ({ ...current, ...patch }));
  };
  const isAccident = source === "accident";

  return (
    <section className="rounded-2xl border border-line bg-surface/75 p-4">
      <h2 className="mb-3 text-sm font-semibold text-fg">دفتر و کروکی</h2>
      {!canEdit && (
        <div className="mb-3">
          <Notice tone="amber">{OFFICE_LOCK_MESSAGE}</Notice>
        </div>
      )}
      {canEdit ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <MyInput
              type="textarea"
              name="editor-office-notes"
              label="توضیحات تکمیلی کارشناس"
              rows={3}
              value={draft.office_notes ?? ""}
              onValueChange={(value) => setField({ office_notes: value })}
            />
          </div>
          {isAccident && (
            <>
              <MyInput
                name="editor-sketch-series"
                label="سری کروکی"
                placeholder="فقط ارقام"
                value={draft.sketch_series ?? ""}
                onValueChange={(value) =>
                  setField({ sketch_series: normalizeNumberText(value) })}
              />
              <MyInput
                name="editor-sketch-serial"
                label="سریال کروکی"
                placeholder="فقط ارقام"
                value={draft.sketch_serial ?? ""}
                onValueChange={(value) =>
                  setField({ sketch_serial: normalizeNumberText(value) })}
              />
            </>
          )}
          {onSave && (
            <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
              <Button
                size="sm"
                disabled={!dirty || saving}
                onClick={onSave}
              >
                ذخیره تغییرات
              </Button>
            </div>
          )}
        </div>
      ) : (
        <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="mb-1 text-fg-muted">توضیحات تکمیلی کارشناس</dt>
            <dd className="whitespace-pre-wrap text-fg">
              {draft.office_notes || "—"}
            </dd>
          </div>
          {isAccident && (
            <>
              <div>
                <dt className="mb-1 text-fg-muted">سری کروکی</dt>
                <dd className="text-fg">{draft.sketch_series || "—"}</dd>
              </div>
              <div>
                <dt className="mb-1 text-fg-muted">سریال کروکی</dt>
                <dd className="text-fg">{draft.sketch_serial || "—"}</dd>
              </div>
            </>
          )}
        </dl>
      )}
    </section>
  );
}
