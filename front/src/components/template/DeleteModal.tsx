import React, { FC, ReactNode, useEffect } from "react";
import { useScrollLock } from "@/hooks/useScrollLock";

interface IProps {
  onConfirm: () => void;
  onCancel: () => void;
  message: string;
  isVisible: boolean;
  isHardCascade: boolean;
  onHardCascadeChange: (value: boolean) => void;
  /**
   * Shown in place of the generic cascade hint once the user opts in. Pages that
   * know what a cascade actually destroys (an organization takes its units,
   * people and accidents with it) should spell that out here.
   */
  cascadeWarning?: ReactNode;
  /** Disables both actions and swaps the confirm label for a spinner. */
  isProcessing?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
}

export const DeleteModal: FC<IProps> = ({
  onConfirm,
  onCancel,
  message,
  isVisible,
  isHardCascade,
  onHardCascadeChange,
  cascadeWarning,
  isProcessing = false,
  confirmLabel = "تایید",
  cancelLabel = "لغو",
}) => {
  // Prevent background scrolling when modal is open
  useScrollLock(isVisible);

  useEffect(() => {
    if (!isVisible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isProcessing) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isVisible, isProcessing, onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm transition-opacity duration-300 ${
        isVisible
          ? "opacity-100 pointer-events-auto"
          : "opacity-0 pointer-events-none"
      }`}
    >
      <div
        className={`w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center shadow-2xl transition-transform duration-300 ${
          isVisible ? "scale-100" : "scale-90"
        }`}
      >
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-danger-border bg-danger-soft">
          <svg
            className="h-5 w-5 text-danger-fg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01" />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
            />
          </svg>
        </div>

        <p className="mb-5 text-sm leading-6 text-fg-muted">{message}</p>

        <div className="mb-5 rounded-xl border border-line bg-surface-sunken p-3 text-right">
          <p className="mb-2 text-xs text-fg">آیا اسناد وابسته نیز حذف شوند؟</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onHardCascadeChange(true)}
              disabled={isProcessing}
              aria-pressed={isHardCascade}
              className={`flex-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 disabled:cursor-not-allowed disabled:opacity-50 ${
                isHardCascade
                  ? "border-danger bg-danger text-on-brand hover:opacity-90"
                  : "border-line text-fg-muted hover:border-line-strong hover:bg-surface-hover hover:text-fg"
              }`}
            >
              بله
            </button>
            <button
              type="button"
              onClick={() => onHardCascadeChange(false)}
              disabled={isProcessing}
              aria-pressed={!isHardCascade}
              className={`flex-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 disabled:cursor-not-allowed disabled:opacity-50 ${
                !isHardCascade
                  ? "border-line-strong bg-surface-hover text-fg"
                  : "border-line text-fg-muted hover:border-line-strong hover:bg-surface-hover hover:text-fg"
              }`}
            >
              خیر
            </button>
          </div>
        </div>

        {isHardCascade &&
          (cascadeWarning ?? (
            <p className="mb-5 rounded-xl border border-danger-border bg-danger-soft p-3 text-right text-xs leading-6 text-danger-fg">
              تمامی اسناد وابسته به این مورد برای همیشه حذف می‌شوند. این عمل
              قابل بازگشت نیست.
            </p>
          ))}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isProcessing}
            className="rounded-lg border border-line bg-surface-sunken px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-line-strong hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-danger px-4 py-2 text-sm font-medium text-on-brand transition-opacity duration-200 hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-danger/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isProcessing && (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
            )}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
