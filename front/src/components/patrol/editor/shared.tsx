"use client";

import { useEffect, useRef, useState } from "react";
import MyInput from "@/components/atoms/MyInput";
import { RefSelect, type RefOption } from "@/components/atoms/RefSelect";
import type { Ref } from "@/types/report-detail";

export const toAsciiDigits = (value: string): string => {
  let result = "";
  for (const char of value ?? "") {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x06f0 && code <= 0x06f9) {
      result += String(code - 0x06f0);
    } else if (code >= 0x0660 && code <= 0x0669) {
      result += String(code - 0x0660);
    } else {
      result += char;
    }
  }
  return result;
};

export type EditorSelectOption = { value: string; label: string };

export const SEX_OPTIONS: readonly EditorSelectOption[] = [
  { value: "Male", label: "مرد" },
  { value: "Female", label: "زن" },
  { value: "Other", label: "سایر" },
];

export type PersonSex = "Male" | "Female" | "Other";

export function sexFromSelect(value: string): PersonSex | undefined {
  return value === "Male" || value === "Female" || value === "Other"
    ? value
    : undefined;
}

export function SelectField({
  id,
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder,
  error,
  onBlur,
}: {
  id: string;
  label: string;
  value?: string;
  options: readonly EditorSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  error?: string | null;
  onBlur?: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        className="text-right text-sm font-medium text-fg-muted"
      >
        {label}
      </label>
      <select
        id={id}
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        className={`w-full rounded-xl border bg-surface-sunken px-3 py-2.5 text-right text-sm text-fg outline-none transition-colors duration-200 focus:border-blue-400/50 disabled:cursor-not-allowed disabled:opacity-50 ${
          error
            ? "border-rose-400/50"
            : "border-line hover:border-line-strong"
        }`}
      >
        {placeholder !== undefined && (
          <option value="">{placeholder}</option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="text-xs font-medium text-rose-400">{error}</p>
      )}
    </div>
  );
}

export function SingleRefField({
  id,
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  options: RefOption[];
  value?: Ref;
  onChange: (next?: Ref) => void;
  disabled?: boolean;
}) {
  const current: RefOption | null = value?._id
    ? { value: value._id, label: value.name ?? value._id }
    : null;
  const merged =
    current && !options.some((option) => option.value === current.value)
      ? [current, ...options]
      : options;

  return (
    <RefSelect
      instanceId={id}
      label={label}
      options={merged}
      value={current}
      placeholder="انتخاب کنید"
      disabled={disabled}
      onChange={(next) =>
        onChange(next ? { _id: next.value, name: next.label } : undefined)}
    />
  );
}

export function MultiRefField({
  id,
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  options: RefOption[];
  value?: Ref[];
  onChange: (next: Ref[]) => void;
  disabled?: boolean;
}) {
  const current: RefOption[] = (value ?? [])
    .filter((ref): ref is Ref & { _id: string } => Boolean(ref?._id))
    .map((ref) => ({ value: ref._id, label: ref.name ?? ref._id }));
  const missing = current.filter(
    (item) => !options.some((option) => option.value === item.value),
  );
  const merged = [...missing, ...options];

  return (
    <RefSelect
      multiple
      instanceId={id}
      label={label}
      options={merged}
      value={current}
      placeholder="انتخاب کنید"
      disabled={disabled}
      onChange={(next) =>
        onChange(
          next.map((option) => ({
            _id: option.value,
            name: option.label,
          })),
        )}
    />
  );
}

export function BoolField({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked?: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface-sunken px-3 py-2.5 text-sm text-fg">
      <input
        type="checkbox"
        checked={!!checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4"
      />
      <span>{label}</span>
    </label>
  );
}

export function IntegerField({
  name,
  label,
  value,
  onChange,
  disabled,
}: {
  name: string;
  label: string;
  value?: number;
  onChange: (value?: number) => void;
  disabled?: boolean;
}) {
  const external = value === undefined || value === null ? "" : String(value);
  const [text, setText] = useState(external);
  const last = useRef(external);

  useEffect(() => {
    if (external === last.current) return;
    last.current = external;
    setText(external);
  }, [external]);

  return (
    <div className={disabled ? "pointer-events-none opacity-60" : undefined}>
      <MyInput
        name={name}
        label={label}
        value={text}
        onValueChange={(raw) => {
          if (disabled) return;
          const digits = toAsciiDigits(raw).replace(/[^\d]/g, "");
          setText(digits);
          const next = digits ? Number(digits) : undefined;
          last.current = next === undefined ? "" : String(next);
          onChange(next);
        }}
      />
    </div>
  );
}

export function DecimalField({
  name,
  label,
  value,
  onChange,
  disabled,
}: {
  name: string;
  label: string;
  value?: number;
  onChange: (value?: number) => void;
  disabled?: boolean;
}) {
  const external = value === undefined || value === null ? "" : String(value);
  const [text, setText] = useState(external);
  const last = useRef(external);

  useEffect(() => {
    if (external === last.current) return;
    last.current = external;
    setText(external);
  }, [external]);

  return (
    <div className={disabled ? "pointer-events-none opacity-60" : undefined}>
      <MyInput
        name={name}
        label={label}
        value={text}
        onValueChange={(raw) => {
          if (disabled) return;
          const normalized = toAsciiDigits(raw).replace(/[^\d.]/g, "");
          const dot = normalized.indexOf(".");
          const cleaned =
            dot >= 0
              ? normalized.slice(0, dot + 1) +
                normalized.slice(dot + 1).replace(/\./g, "")
              : normalized;
          setText(cleaned);
          if (!cleaned) {
            last.current = "";
            onChange(undefined);
            return;
          }
          if (cleaned === "." || !/^\d+(\.\d*)?$/.test(cleaned)) {
            last.current = "-1";
            onChange(-1);
            return;
          }
          const next = Number(cleaned);
          last.current = String(next);
          onChange(next);
        }}
      />
    </div>
  );
}
