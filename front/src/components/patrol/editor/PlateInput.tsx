"use client";

import { useId, useState } from "react";
import { SelectField } from "@/components/patrol/editor/shared";
import type { EditorLookups } from "@/components/patrol/editor/lookups";
import type { VehicleDto } from "@/types/report-detail";
import {
  PLATE_KIND_LABELS,
  PLATE_PART_SPECS,
  normalizePlatePart,
  plateKindFromPlaqueTypeName,
  platePartsFromTuple,
  platePartsToTuple,
  plaqueTypeNameForKind,
  validatePlateParts,
  type PlateKind,
} from "@/utils/plate";

const KIND_OPTIONS = (Object.keys(PLATE_KIND_LABELS) as PlateKind[]).map(
  (kind) => ({ value: kind, label: PLATE_KIND_LABELS[kind] }),
);

const MISSING_TYPE_NOTE =
  "این نوع پلاک در فهرست مراجع ثبت نشده است؛ نوع پلاک ذخیره‌شده تغییر نمی‌کند و نوع جدید فقط با وجود مرجع متناظر ذخیره می‌شود.";

export function PlateInput({
  vehicle,
  lookups,
  disabled,
  onChange,
}: {
  vehicle: VehicleDto;
  lookups: EditorLookups;
  disabled?: boolean;
  onChange: (next: VehicleDto) => void;
}) {
  const id = useId();
  const [touched, setTouched] = useState(false);
  const [missingTypeNote, setMissingTypeNote] = useState<string | null>(null);

  const kind =
    plateKindFromPlaqueTypeName(vehicle.plaque_type?.name) ?? "national";
  const specs = PLATE_PART_SPECS[kind];
  const parts = platePartsFromTuple(kind, vehicle.plaque_no);
  const error = touched ? validatePlateParts(kind, parts) : null;

  const setParts = (nextParts: string[]) => {
    onChange({
      ...vehicle,
      plaque_no: kind === "unavailable"
        ? undefined
        : platePartsToTuple(nextParts),
    });
  };

  const handleKindChange = (nextValue: string) => {
    const nextKind = nextValue as PlateKind;
    const targetLabel = plaqueTypeNameForKind(nextKind);
    const matching = (lookups.plaque_type ?? []).find(
      (option) =>
        option.label === targetLabel ||
        plateKindFromPlaqueTypeName(option.label) === nextKind,
    );
    setTouched(false);
    if (matching) {
      setMissingTypeNote(null);
    } else {
      setMissingTypeNote(MISSING_TYPE_NOTE);
    }
    onChange({
      ...vehicle,
      plaque_no: nextKind === "unavailable"
        ? undefined
        : platePartsToTuple([]),
      plaque_type: matching
        ? { _id: matching.value, name: matching.label }
        : vehicle.plaque_type,
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface p-3">
      <SelectField
        id={`${id}-kind`}
        label="نوع پلاک"
        value={kind}
        options={KIND_OPTIONS}
        disabled={disabled}
        onChange={handleKindChange}
      />

      {specs.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {specs.map((spec, index) => {
            const partId = `${id}-${spec.key}`;
            const value = parts[index] ?? "";
            if (spec.select) {
              const options = spec.select.map((item) => ({
                value: item,
                label: item,
              }));
              const current = normalizePlatePart(spec, value);
              if (current && !options.some((item) => item.value === current)) {
                options.unshift({ value: current, label: current });
              }
              return (
                <SelectField
                  key={spec.key}
                  id={partId}
                  label={spec.label}
                  value={current}
                  options={options}
                  placeholder="انتخاب کنید"
                  disabled={disabled}
                  onBlur={() => setTouched(true)}
                  onChange={(next) => {
                    const nextParts = [...parts];
                    nextParts[index] = normalizePlatePart(spec, next);
                    setParts(nextParts);
                    setTouched(true);
                  }}
                />
              );
            }
            return (
              <div key={spec.key} className="flex flex-col gap-2">
                <label
                  htmlFor={partId}
                  className="text-right text-sm font-medium text-fg-muted"
                >
                  {spec.label}
                </label>
                <input
                  id={partId}
                  value={value}
                  disabled={disabled}
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={spec.digits}
                  onBlur={() => setTouched(true)}
                  onChange={(event) => {
                    const nextParts = [...parts];
                    nextParts[index] = normalizePlatePart(
                      spec,
                      event.target.value,
                    );
                    setParts(nextParts);
                  }}
                  className="w-full rounded-xl border border-line bg-surface-sunken px-3 py-2.5 text-left text-sm text-fg outline-none transition-colors duration-200 hover:border-line-strong focus:border-blue-400/50 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
            );
          })}
        </div>
      )}

      {specs.length === 0 && (
        <p className="text-xs text-fg-faint">
          برای این نوع پلاک، اجزای شماره پلاک ثبت نمی‌شود.
        </p>
      )}

      {error && <p className="text-xs font-medium text-rose-400">{error}</p>}
      {missingTypeNote && (
        <p className="text-xs font-medium text-amber-400">
          {missingTypeNote}
        </p>
      )}
    </div>
  );
}
