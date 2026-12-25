"use client";

import MyInput from "@/components/atoms/MyInput";
import { Button } from "@/components/atoms/Button";
import { Pill } from "@/components/report/kit";
import { FacilityDamageSection } from "@/components/report/FacilityDamageSection";
import { UnavailableNote } from "@/components/patrol/ui";
import {
  BoolField,
  DecimalField,
  SingleRefField,
} from "@/components/patrol/editor/shared";
import type { EditorLookups } from "@/components/patrol/editor/lookups";
import type { FacilityDamageDto } from "@/types/report-detail";

export function DamageEditor({
  damages,
  lookups,
  canEdit,
  onChange,
}: {
  damages: FacilityDamageDto[];
  lookups: EditorLookups;
  canEdit: boolean;
  onChange: (damages: FacilityDamageDto[]) => void;
}) {
  if (!canEdit) return <FacilityDamageSection damages={damages} />;

  const addDamage = () => onChange([...damages, {}]);
  const updateDamage = (index: number, next: FacilityDamageDto) => {
    onChange(damages.map((damage, itemIndex) =>
      itemIndex === index ? next : damage
    ));
  };
  const removeDamage = (index: number) => {
    if (!window.confirm("این مورد خسارت از گزارش حذف شود؟")) return;
    onChange(damages.filter((_, itemIndex) => itemIndex !== index));
  };

  return (
    <section className="rounded-2xl border border-line bg-surface/75 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold text-fg">خسارت به تأسیسات</h2>
          <span className="text-xs text-fg-faint">
            {damages.length.toLocaleString("fa-IR")}
          </span>
        </div>
        <Button size="sm" onClick={addDamage}>
          افزودن خسارت
        </Button>
      </div>

      {damages.length ? (
        <div className="space-y-2.5">
          {damages.map((damage, index) => (
            <DamageCard
              key={index}
              damage={damage}
              index={index}
              lookups={lookups}
              onChange={(next) => updateDamage(index, next)}
              onRemove={() => removeDamage(index)}
            />
          ))}
        </div>
      ) : (
        <p className="text-xs text-fg-faint">
          موردی از خسارت تأسیسات ثبت نشده است.
        </p>
      )}

      <div className="mt-3">
        <UnavailableNote>
          ردیف‌های تفصیلی خسارت، اجزای آسیب‌دیده و واحدهای اندازه‌گیری بیش از شکل
          فعلی داده در این نسخه ذخیره نمی‌شوند.
        </UnavailableNote>
      </div>
    </section>
  );
}

function DamageCard({
  damage,
  index,
  lookups,
  onChange,
  onRemove,
}: {
  damage: FacilityDamageDto;
  index: number;
  lookups: EditorLookups;
  onChange: (next: FacilityDamageDto) => void;
  onRemove: () => void;
}) {
  const prefix = `editor-damage-${index}`;
  const setField = (patch: Partial<FacilityDamageDto>) => {
    onChange({ ...damage, ...patch });
  };
  const images = damage.images ?? [];

  return (
    <article className="rounded-xl border border-line bg-surface-sunken p-3">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-fg">
          خسارت {(index + 1).toLocaleString("fa-IR")}
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {damage.creates_hazard && <Pill tone="rose">ایجاد خطر</Pill>}
          <Button variant="danger" size="sm" onClick={onRemove}>
            حذف خسارت
          </Button>
        </span>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SingleRefField
          id={`${prefix}-asset-group`}
          label="گروه دارایی"
          options={lookups.asset_group ?? []}
          value={damage.asset_group}
          onChange={(asset_group) => setField({ asset_group })}
        />
        <MyInput
          name={`${prefix}-asset-code`}
          label="کد دارایی"
          value={damage.asset_code ?? ""}
          onValueChange={(asset_code) => setField({ asset_code })}
        />
        <MyInput
          name={`${prefix}-damage-type`}
          label="نوع خسارت"
          value={damage.damage_type ?? ""}
          onValueChange={(damage_type) => setField({ damage_type })}
        />
        <SingleRefField
          id={`${prefix}-damage-severity`}
          label="شدت خسارت"
          options={lookups.damage_severity ?? []}
          value={damage.damage_severity}
          onChange={(damage_severity) => setField({ damage_severity })}
        />
        <DecimalField
          name={`${prefix}-quantity`}
          label="مقدار"
          value={damage.quantity}
          onChange={(quantity) => setField({ quantity })}
        />
        <MyInput
          name={`${prefix}-unit`}
          label="واحد"
          value={damage.unit ?? ""}
          onValueChange={(unit) => setField({ unit })}
        />
        <BoolField
          label="ایجاد خطر"
          checked={damage.creates_hazard}
          onChange={(creates_hazard) => setField({ creates_hazard })}
        />
        <BoolField
          label="نیاز به تعمیر"
          checked={damage.needs_repair}
          onChange={(needs_repair) => setField({ needs_repair })}
        />
        <div className="sm:col-span-2 lg:col-span-3">
          <MyInput
            name={`${prefix}-temporary-action`}
            label="اقدام موقت"
            type="textarea"
            rows={2}
            value={damage.temporary_action ?? ""}
            onValueChange={(temporary_action) =>
              setField({ temporary_action })}
          />
        </div>
      </div>

      {images.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Pill>
            {images.length.toLocaleString("fa-IR")} تصویر ثبت‌شده (حفظ می‌شود)
          </Pill>
        </div>
      )}
    </article>
  );
}
