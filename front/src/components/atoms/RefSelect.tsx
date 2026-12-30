"use client";

import dynamic from "next/dynamic";
import { useSelectStyles } from "@/utils/select-styles";

/**
 * `react-select` پشت `dynamic(..., { ssr: false })` تایپش را از دست می‌دهد و
 * هر فرمی که از آن استفاده کند ناچار `as any` می‌نویسد — همان چیزی که
 * `FormCreateCity` و هم‌خانواده‌هایش را وادار کرده کل فایل را با
 * `eslint-disable` بگذرانند.
 *
 * این پوشش تایپ را نگه می‌دارد: ژنریک‌ها تا `Select` می‌رسند و مصرف‌کننده
 * بدون cast تایپ می‌شود. کنترل‌شده است (نه RHF) تا بشود در فرم‌های
 * `useState` هم استفاده‌اش کرد.
 *
 * از `react-select/async` استفاده نمی‌کنیم: `cacheOptions` نخستین فهرست خالی
 * را برای همیشه نگه می‌داشت و منو خالی می‌ماند. همه‌ی مصرف‌کننده‌ها از قبل
 * `options` را بارگذاری می‌کنند و فیلتر را سمت کلاینت با `onFilter` انجام
 * می‌دهند، پس `Select` ساده کافی است.
 */
const Select = dynamic(() => import("react-select"), { ssr: false });

export type RefOption = { value: string; label: string };

type BaseProps = {
  /** شناسه‌ی یکتا — `react-select` برای چند نمونه روی یک صفحه لازمش دارد. */
  instanceId: string;
  label: string;
  /** گزینه‌های از پیش‌بارگذاری‌شده. */
  options: RefOption[];
  /** فیلتر سمت کلاینت روی `options`؛ برای فهرست‌های کوچک کافی است. */
  onFilter?: (input: string) => RefOption[];
  placeholder?: string;
  errorMessage?: string;
  /** فیلد غیرقابل‌تغییر (مثل راهِ سازمان که یک‌بار تعیین می‌شود). */
  disabled?: boolean;
  /** جستجوی سمت سرور؛ با هر تغییر عبارت جستجو صدا زده می‌شود. */
  onSearch?: (input: string) => void;
  /** فهرست گزینه‌ها در حال دریافت است. */
  loading?: boolean;
  /** چیدمان راست‌به‌چپ. */
  rtl?: boolean;
};

type SingleProps = BaseProps & {
  multiple?: false;
  value: RefOption | null;
  onChange: (value: RefOption | null) => void;
};

type MultiProps = BaseProps & {
  multiple: true;
  value: RefOption[];
  onChange: (value: RefOption[]) => void;
};

export type RefSelectProps = SingleProps | MultiProps;

export function RefSelect(props: RefSelectProps) {
  const {
    instanceId,
    label,
    options,
    onFilter,
    placeholder,
    errorMessage,
    value,
    onChange,
    multiple,
    disabled,
    onSearch,
    loading,
    rtl,
  } = props;

  const styles = useSelectStyles(errorMessage, { rtl });

  const filterOption = (
    option: unknown,
    inputValue: string,
  ): boolean => {
    const input = inputValue.trim().toLowerCase();
    if (!input) return true;
    const rows = onFilter
      ? onFilter(inputValue)
      : options.filter((row) =>
        row.label.toLowerCase().includes(input) ||
        row.value.toLowerCase().includes(input)
      );
    const value = (option as RefOption | undefined)?.value;
    return rows.some((row) => row.value === value);
  };

  return (
    <div className="space-y-1">
      {label && (
        <label className="block text-sm font-medium text-fg-muted">{label}</label>
      )}
      <Select
        instanceId={instanceId}
        isClearable={!multiple && !disabled}
        isDisabled={disabled}
        isMulti={multiple}
        isLoading={loading}
        isRtl={rtl}
        filterOption={filterOption}
        onInputChange={(input, action) => {
          if (action.action === "input-change") onSearch?.(input);
        }}
        noOptionsMessage={() =>
          loading ? "در حال بارگذاری…" : "گزینه‌ای یافت نشد"
        }
        loadingMessage={() => "در حال بارگذاری…"}
        onChange={(opt) => {
          if (multiple) {
            onChange((opt as RefOption[] | null) ?? []);
          } else {
            onChange((opt as RefOption | null) ?? null);
          }
        }}
        options={options}
        placeholder={placeholder}
        styles={styles}
        value={value}
      />
      {errorMessage && (
        <p className="text-xs font-medium text-rose-400">{errorMessage}</p>
      )}
    </div>
  );
}

export default RefSelect;
