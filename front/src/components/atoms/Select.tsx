"use client";
import React, { useEffect, useState } from "react";
import Select, { PropsValue } from "react-select";
import {
  FieldValues,
  FieldPath,
  UseFormSetValue,
  PathValue,
  Path,
} from "react-hook-form";
import { ReactSelectOption } from "@/types/option";
import { useSelectStyles } from "@/utils/select-styles";

interface CommonSelectProps {
  label?: string;
  options: ReactSelectOption[];
  placeholder?: string;
  className?: string;
  errMsg?: string;
  disabled?: boolean;
  clearable?: boolean;
  /**
   * The option list is still being fetched. Renders react-select's own spinner
   * and, with the menu open, its loading message — instead of a control that
   * looks ready and answers «گزینه‌ای یافت نشد» while the list is on its way.
   */
  loading?: boolean;
  /** Accessible name for controls that carry no visible `label`. */
  ariaLabel?: string;
  /** Control height. Defaults to 44px; pass a smaller value for dense rows. */
  minHeight?: string;
}

const LOADING_PLACEHOLDER = "در حال بارگذاری…";

/** react-hook-form mode */
interface RhfSelectProps<T extends FieldValues = FieldValues>
  extends CommonSelectProps {
  name: FieldPath<T>;
  setValue: UseFormSetValue<T>;
  labelAsValue?: boolean;
  defaultValue?: PropsValue<ReactSelectOption>;
}

/** plain controlled mode (filters & simple forms) */
interface ControlledSelectProps extends CommonSelectProps {
  name?: string;
  value: string;
  onValueChange: (value: string) => void;
}

export type SelectBoxProps<T extends FieldValues = FieldValues> =
  | RhfSelectProps<T>
  | ControlledSelectProps;

const SelectBox = <T extends FieldValues = FieldValues>(
  props: SelectBoxProps<T>,
) => {
  const {
    options,
    placeholder = "انتخاب کنید",
    className = "",
    errMsg,
    disabled = false,
    clearable,
    loading = false,
    ariaLabel,
    minHeight,
  } = props;
  const id = props.name || props.label;
  const styles = useSelectStyles(errMsg, { minHeight });

  // react-select renders an aria-live region on the server; render it only after
  // mount to avoid React hydration mismatches (SSR) on pages that use SelectBox.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const selectedOption =
    "value" in props
      ? options.find((option) => option.value === props.value) ?? null
      : null;

  const isClearable = clearable ?? !("setValue" in props);

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {props.label && (
        <label htmlFor={id} className="text-sm font-medium text-fg-muted">
          {props.label}
        </label>
      )}
      {mounted ? (
        <Select
          id={id}
          options={options}
          value={"value" in props ? selectedOption : undefined}
          defaultValue={"defaultValue" in props ? props.defaultValue : undefined}
          isDisabled={disabled}
          isLoading={loading}
          isClearable={isClearable}
          aria-label={ariaLabel}
          onChange={(newVal) => {
            if ("setValue" in props) {
              if (!newVal) return;
              props.setValue(
                props.name,
                (props.labelAsValue ? newVal.label : newVal.value) as unknown as PathValue<
                  T,
                  Path<T>
                >,
              );
            } else {
              props.onValueChange(newVal ? String(newVal.value) : "");
            }
          }}
          placeholder={loading ? LOADING_PLACEHOLDER : placeholder}
          noOptionsMessage={() => "گزینه‌ای یافت نشد"}
          loadingMessage={() => LOADING_PLACEHOLDER}
          isRtl
          styles={styles}
          className="text-sm"
        />
      ) : (
        <div aria-hidden style={{ minHeight: minHeight ?? "44px" }} />
      )}
      {errMsg && (
        <span className="text-xs font-medium text-rose-400">{errMsg}</span>
      )}
    </div>
  );
};

export default SelectBox;
