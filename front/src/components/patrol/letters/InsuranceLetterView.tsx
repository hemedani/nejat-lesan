"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type ReactNode,
} from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";

import { fetchInsuranceSources } from "@/app/actions/incident_report/getInsuranceSources";
import { Button } from "@/components/atoms/Button";
import { DarkModal } from "@/components/patrol/DarkModal";
import { LetterCalendar } from "@/components/patrol/letters/LetterCalendar";
import { PageSkeleton, RetryErrorBox } from "@/components/patrol/ui";
import type { ReportSource } from "@/types/report-detail";
import { getPatrolErrorMessage } from "@/utils/api-response";
import { formatJalaliDateTime } from "@/utils/formatters";
import { ensureLetterFont, printLetter } from "@/utils/letter-print";
import { LETTER_CSS } from "@/utils/letter-style";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { reportDetailHref } from "@/utils/report-routes";
import {
  LETTER_AMOUNT_ERROR,
  LETTER_BANK_ACCOUNTS,
  LETTER_COLUMN_TITLES,
  LETTER_DOCX_MIME,
  LETTER_FIELD_GROUPS,
  LETTER_FOOTER_SRC,
  LETTER_FONT_MISSING_MESSAGE,
  LETTER_HEADER_SRC,
  LETTER_NOTICES,
  LETTER_PRINT_FONT_BLOCKED,
  LETTER_QUANTITY_INPUT_ERROR,
  LETTER_ROW_FIELDS,
  LETTER_ROW_REVIEW_WARNING,
  canonicalLetterQuantity,
  countLetterDigits,
  letterAssess,
  letterCanOpen,
  letterCurrencyDigits,
  letterDisplayValue,
  letterDocxBytes,
  letterDocxFilename,
  letterDraftDirty,
  letterDraftKey,
  letterDraftRecord,
  letterFieldProblem,
  letterIssuedForDraft,
  letterMakeRow,
  letterMarkup,
  letterModel,
  letterNeedsReview,
  letterNewDraft,
  letterRowProblem,
  letterSourceIncomplete,
  letterSourceInfo,
  letterStorageTime,
  letterValidationMessage,
  mergeLetterSources,
  normalizeLetterIds,
  normalizeLetterQuantity,
  positiveLetterAmount,
  readLetterDraft,
  showLetterMoney,
  showLetterQuantity,
  toLatinDigits,
  toPersianDigits,
  validLetterQuantity,
  writeLetterDraft,
  type LetterDraft,
  type LetterFieldDef,
  type LetterFieldKey,
  type LetterFields,
  type LetterIssued,
  type LetterModel,
  type LetterRow,
  type LetterRowKey,
  type LetterSourceInfo,
  type LetterStorage,
} from "@/utils/review-letter";

const ROW_KEYS = Object.keys(LETTER_ROW_FIELDS) as LetterRowKey[];

const readStorage = (): LetterStorage | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

const cloneDraft = (draft: LetterDraft): LetterDraft =>
  JSON.parse(JSON.stringify(draft)) as LetterDraft;

function withItem<T>(set: Set<T>, item: T): Set<T> {
  const next = new Set(set);
  next.add(item);
  return next;
}

function withoutItem<T>(map: Map<string, T>, key: string): Map<string, T> {
  const next = new Map(map);
  next.delete(key);
  return next;
}

const loadLetterImage = async (src: string): Promise<Uint8Array> => {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`image ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};

const occurredLabel = (value?: string): string => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : formatJalaliDateTime(date);
};

/**
 * Insurance letter editor host.
 *
 * Loads one or more saved reports, verifies eligibility (redirecting to the
 * archive when a source is no longer eligible), restores the browser-local
 * draft, and renders the field groups, editable BigInt table and live letter
 * preview. Print and Word output re-fetch the sources, finalize (persisting) an
 * issued snapshot before producing the file, and refuse print without B Nazanin.
 */
export function InsuranceLetterView() {
  const params = useParams<{ ids: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const ids = useMemo(
    () => normalizeLetterIds(String(params?.ids ?? "").split("+")),
    [params?.ids],
  );
  const fromIndex = searchParams?.get("from") === "letters";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [info, setInfo] = useState<LetterSourceInfo | null>(null);
  const [firstSource, setFirstSource] = useState<ReportSource>("accident");
  const [draft, setDraft] = useState<LetterDraft | null>(null);
  const [savedState, setSavedState] = useState("");
  const [savedAt, setSavedAt] = useState("");
  const [storedRaw, setStoredRaw] = useState<string | null>(null);
  const [issuedLetters, setIssuedLetters] = useState<LetterIssued[]>([]);
  const [loadNotice, setLoadNotice] = useState("");
  const [attemptedOutput, setAttemptedOutput] = useState(false);
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [rejected, setRejected] = useState<Map<string, string>>(
    () => new Map(),
  );
  const [fontState, setFontState] = useState<"pending" | "ready" | "missing">(
    "pending",
  );
  const [printing, setPrinting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleteRowId, setDeleteRowId] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);

  const pageRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<HTMLElement>(null);
  const itemsTitleRef = useRef<HTMLHeadingElement>(null);
  const damageSummaryRef = useRef<HTMLInputElement>(null);
  const amountRefs = useRef(new Map<string, HTMLInputElement>());
  const quantityRefs = useRef(new Map<string, HTMLInputElement>());
  const descriptionRefs = useRef(new Map<string, HTMLInputElement>());
  const pendingAmountCaret = useRef<{ rowId: string; digits: number } | null>(
    null,
  );
  const pendingQuantityCaret = useRef<{ rowId: string; caret: number } | null>(
    null,
  );
  const pendingRowFocus = useRef<string | null>(null);

  const data = useMemo(
    () => (draft && info ? letterAssess(draft, info) : null),
    [draft, info],
  );
  const letter = useMemo(() => {
    if (!draft || !data) return null;
    const issued = letterIssuedForDraft(issuedLetters, draft);
    return issued?.letter ?? letterModel(draft, data);
  }, [data, draft, issuedLetters]);
  const markup = useMemo(() => (letter ? letterMarkup(letter) : ""), [letter]);
  const dirty = draft ? letterDraftDirty(draft, savedState) : false;

  const applyAmount = useCallback(
    (
      rowId: string,
      digits: string | null,
      caretDigits: number,
      fromDeletion = false,
    ) => {
      const token = `${rowId}:amount`;
      setTouched((current) => withItem(current, token));
      const value = digits?.replace(/^0+(?=\d)/, "");
      if (value === undefined || (value === "0" && !fromDeletion)) {
        setRejected((current) =>
          new Map(current).set(token, LETTER_AMOUNT_ERROR)
        );
      } else {
        setRejected((current) => withoutItem(current, token));
        const amount = value === "0" ? "" : value;
        setDraft((current) =>
          current
            ? {
              ...current,
              rows: current.rows.map((row) =>
                row.id === rowId
                  ? {
                    ...row,
                    amount,
                    pricedQuantity: amount
                      ? canonicalLetterQuantity(row.quantity)
                      : "",
                  }
                  : row
              ),
            }
            : current
        );
      }
      pendingAmountCaret.current = { rowId, digits: caretDigits };
    },
    [],
  );

  // Load the saved sources and restore (or seed) the draft for these ids.
  useEffect(() => {
    let cancelled = false;
    if (!ids.length) {
      router.replace(patrolManagerRoutes.letters());
      return;
    }
    setLoading(true);
    setLoadError(null);
    void (async () => {
      try {
        const { sources: results } = await fetchInsuranceSources(ids);
        if (cancelled) return;
        const failure = results.find(
          (item) => item.error || !item.report || !item.source,
        );
        if (failure) {
          setLoadError(failure.error || "گزارش یافت نشد.");
          return;
        }
        const eligible = results.every((item) =>
          letterCanOpen(item.report!, item.source!)
        );
        if (!eligible) {
          router.replace(patrolManagerRoutes.archive());
          return;
        }
        const merged = mergeLetterSources(
          results.map((item) => letterSourceInfo(item.report!, item.source!)),
        );
        const reportId = ids[0];
        const read = readLetterDraft(
          readStorage(),
          letterDraftKey(ids),
          reportId,
        );
        const initial: LetterDraft = read.record
          ? {
            reportId: read.record.reportId,
            fields: read.record.fields,
            rows: read.record.rows,
          }
          : letterNewDraft(reportId, merged);
        setInfo(merged);
        setFirstSource(results[0].source ?? "accident");
        setDraft(initial);
        setSavedState(JSON.stringify(initial));
        setSavedAt(read.record?.savedAt ?? "");
        setStoredRaw(read.raw);
        setIssuedLetters(read.record?.issuedLetters ?? []);
        setLoadNotice(read.notice);
        setAttemptedOutput(false);
        setTouched(new Set());
        setRejected(new Map());
      } catch (cause) {
        if (!cancelled) setLoadError(getPatrolErrorMessage(cause));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ids, reloadToken, router]);

  // Probe the locally installed B Nazanin face once; printing depends on it.
  useEffect(() => {
    let cancelled = false;
    void ensureLetterFont().then((state) => {
      if (!cancelled) setFontState(state);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Deleting a thousands separator with Backspace/Delete removes the digit it
  // groups instead of leaving a half-typed separator behind (prototype's
  // beforeinput guard).
  useEffect(() => {
    const container = itemsRef.current;
    if (!container || !draft) return;
    const handleBeforeInput = (event: Event) => {
      const input = event as InputEvent;
      const control = input.target;
      if (!(control instanceof HTMLInputElement)) return;
      if (control.dataset.letterRowField !== "amount") return;
      if (
        input.inputType !== "deleteContentForward" &&
        input.inputType !== "deleteContentBackward"
      ) {
        return;
      }
      const cursor = control.selectionStart;
      if (cursor === null || cursor !== control.selectionEnd) return;
      const backspace = input.inputType === "deleteContentBackward";
      if (control.value[cursor - Number(backspace)] !== "٬") return;
      const rowId = control.closest<HTMLElement>("[data-letter-row]")?.dataset
        .letterRow;
      const row = draft.rows.find((item) => item.id === rowId);
      if (!row || !input.cancelable) return;
      const position = countLetterDigits(control.value.slice(0, cursor)) -
        Number(backspace);
      if (position < 0 || position >= row.amount.length) return;
      input.preventDefault();
      applyAmount(
        row.id,
        row.amount.slice(0, position) + row.amount.slice(position + 1),
        position,
        true,
      );
    };
    container.addEventListener("beforeinput", handleBeforeInput);
    return () => container.removeEventListener("beforeinput", handleBeforeInput);
  }, [applyAmount, draft]);

  // Restore the caret after a controlled amount/quantity value was reformatted.
  useEffect(() => {
    const amount = pendingAmountCaret.current;
    if (amount) {
      pendingAmountCaret.current = null;
      const control = amountRefs.current.get(amount.rowId);
      if (control && document.activeElement === control) {
        const displayed = control.value;
        let position = 0;
        let remaining = amount.digits;
        while (position < displayed.length && remaining > 0) {
          if (displayed[position] !== "٬") remaining -= 1;
          position += 1;
        }
        try {
          control.setSelectionRange(position, position);
        } catch {
          // Selection is unavailable on some input states; value is still right.
        }
      }
    }
    const quantity = pendingQuantityCaret.current;
    if (quantity) {
      pendingQuantityCaret.current = null;
      const control = quantityRefs.current.get(quantity.rowId);
      if (control && document.activeElement === control) {
        const position = Math.min(quantity.caret, control.value.length);
        try {
          control.setSelectionRange(position, position);
        } catch {
          // See above.
        }
      }
    }
  });

  // Focus the row added/neighboring the removed one after the table re-renders.
  useEffect(() => {
    const rowId = pendingRowFocus.current;
    if (!rowId) return;
    pendingRowFocus.current = null;
    const target = rowId === "__add__"
      ? document.getElementById("letter-add-row")
      : descriptionRefs.current.get(rowId) ??
        document.getElementById("letter-add-row");
    target?.focus({ preventScroll: true });
  });

  if (loading) return <PageSkeleton blocks={[64, 140, 320]} />;
  if (loadError) {
    return (
      <RetryErrorBox
        message={loadError}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    );
  }
  if (!draft || !info || !data || !letter) {
    return <PageSkeleton blocks={[64, 140, 320]} />;
  }

  const sourceWarning = letterSourceIncomplete(info);
  const occurred = occurredLabel(info.occurredAt);
  const backHref = fromIndex
    ? patrolManagerRoutes.letters()
    : reportDetailHref(patrolManagerRoutes.root(), ids[0] ?? "", firstSource);
  const draftStateText = dirty
    ? "تغییرات ذخیره نشده"
    : savedAt
    ? `پیش‌نویس ذخیره شده · ${letterStorageTime(savedAt)}`
    : "پیش‌نویس جدید";
  const draftStateTone = dirty ? "amber" : savedAt ? "green" : undefined;
  const deleteRow = deleteRowId
    ? draft.rows.find((row) => row.id === deleteRowId) ?? null
    : null;
  const deleteIndex = deleteRow ? draft.rows.indexOf(deleteRow) : -1;

  const touch = (token: string) => {
    setTouched((current) => withItem(current, token));
  };

  const patchField = (key: LetterFieldKey, value: string) => {
    setDraft((current) => {
      if (!current) return current;
      const fields: LetterFields = { ...current.fields };
      if (key === "damageSummary") fields.damageSummary = value;
      else (fields as unknown as Record<string, string>)[key] = value;
      return { ...current, fields };
    });
  };

  const patchRow = (rowId: string, updater: (row: LetterRow) => LetterRow) => {
    setDraft((current) =>
      current
        ? {
          ...current,
          rows: current.rows.map((row) =>
            row.id === rowId ? updater(row) : row
          ),
        }
        : current
    );
  };

  const persist = (issued?: LetterModel): boolean => {
    const key = letterDraftKey(ids);
    const time = new Date().toISOString();
    const archive: LetterIssued[] = issued
      ? [...issuedLetters, { at: time, draft: cloneDraft(draft), letter: issued }]
      : issuedLetters;
    const record = letterDraftRecord(draft, archive, time);
    const result = writeLetterDraft(readStorage(), key, record, storedRaw);
    if (!result.ok) {
      toast.error(result.message);
      return false;
    }
    setIssuedLetters(archive);
    setStoredRaw(result.raw);
    setSavedState(JSON.stringify(draft));
    setSavedAt(time);
    setLoadNotice("");
    if (!issued) toast.success(LETTER_NOTICES.saved);
    return true;
  };

  const jumpToTable = () => {
    itemsRef.current?.scrollIntoView({ block: "start" });
    itemsTitleRef.current?.focus({ preventScroll: true });
  };

  const focusFirstInvalid = () => {
    requestAnimationFrame(() => {
      const page = pageRef.current;
      if (!page) return;
      const first = page.querySelector<HTMLElement>(
        '[data-letter-field][data-invalid="true"], [data-letter-field][aria-invalid="true"], [data-letter-row-field][aria-invalid="true"]',
      );
      if (first) {
        first.scrollIntoView({ block: "center" });
        first.focus({ preventScroll: true });
      } else {
        jumpToTable();
      }
    });
  };

  const verifySources = async (): Promise<LetterSourceInfo | null> => {
    try {
      const { sources: results } = await fetchInsuranceSources(ids);
      const failure = results.find(
        (item) => item.error || !item.report || !item.source,
      );
      if (failure) {
        toast.error(failure.error || "گزارش یافت نشد.");
        return null;
      }
      if (
        !results.every((item) => letterCanOpen(item.report!, item.source!))
      ) {
        router.replace(patrolManagerRoutes.archive());
        return null;
      }
      return mergeLetterSources(
        results.map((item) => letterSourceInfo(item.report!, item.source!)),
      );
    } catch (cause) {
      toast.error(getPatrolErrorMessage(cause));
      return null;
    }
  };

  const prepareOutput = async (): Promise<
    { letter: LetterModel; reportNumber: string } | null
  > => {
    const refreshed = await verifySources();
    if (!refreshed) return null;
    setInfo(refreshed);
    const current = letterAssess(draft, refreshed);
    if (!current.ready) {
      setAttemptedOutput(true);
      focusFirstInvalid();
      toast.error(LETTER_NOTICES.outputIncomplete);
      return null;
    }
    const existing = letterIssuedForDraft(issuedLetters, draft);
    if (existing) {
      return { letter: existing.letter, reportNumber: refreshed.reportNumber };
    }
    const next = letterModel(draft, current);
    if (!persist(next)) return null;
    return { letter: next, reportNumber: refreshed.reportNumber };
  };

  const handlePrint = async () => {
    if (printing || exporting) return;
    setPrinting(true);
    try {
      const output = await prepareOutput();
      if (!output) return;
      const font = await ensureLetterFont();
      setFontState(font);
      if (font !== "ready") {
        toast.error(LETTER_PRINT_FONT_BLOCKED);
        return;
      }
      if (!printLetter(output.letter)) {
        toast.error(
          "پنجره چاپ باز نشد؛ اجازه باز شدن پنجره جدید را در مرورگر فعال کنید.",
        );
      }
    } finally {
      setPrinting(false);
    }
  };

  const handleWord = async () => {
    if (printing || exporting) return;
    setExporting(true);
    try {
      const output = await prepareOutput();
      if (!output) return;
      let header: Uint8Array;
      let footer: Uint8Array;
      try {
        [header, footer] = await Promise.all([
          loadLetterImage(LETTER_HEADER_SRC),
          loadLetterImage(LETTER_FOOTER_SRC),
        ]);
      } catch {
        toast.error("تصویر سربرگ یا پاورقی نامه بارگیری نشد.");
        return;
      }
      const bytes = letterDocxBytes(output.letter, { header, footer });
      const blob = new Blob([bytes as unknown as BlobPart], {
        type: LETTER_DOCX_MIME,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = letterDocxFilename(output.reportNumber);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(
        fontState === "missing"
          ? "فایل Word با تنظیم B Nazanin دانلود شد. برای نمایش صحیح، این فونت باید در Word نصب باشد."
          : "فایل Word آماده دانلود شد.",
      );
    } finally {
      setExporting(false);
    }
  };

  const requestBack = () => {
    if (dirty) setLeaveOpen(true);
    else router.push(backHref);
  };

  const saveAndLeave = () => {
    if (persist()) {
      setLeaveOpen(false);
      router.push(backHref);
    }
  };

  const leaveWithoutSaving = () => {
    setLeaveOpen(false);
    router.push(backHref);
  };

  const handleFieldChange = (field: LetterFieldDef, value: string) => {
    if (field.key === "issueDate") return;
    touch(field.key);
    patchField(field.key, value);
  };

  const handleFieldBlur = (field: LetterFieldDef) => {
    if (field.key === "issueDate") return;
    touch(field.key);
    const shown = letterDisplayValue(draft, field.key, info);
    const value = shown.trim();
    if (!value || letterFieldProblem(field, value)) return;
    if (field.key === "damageSummary") {
      if (draft.fields.damageSummary === null) return;
      if (value !== draft.fields.damageSummary) {
        patchField("damageSummary", value);
      }
      return;
    }
    if (value !== shown) patchField(field.key, value);
  };

  const handleAmountChange = (
    event: ChangeEvent<HTMLInputElement>,
    row: LetterRow,
  ) => {
    const control = event.currentTarget;
    const native = event.nativeEvent as InputEvent;
    const caret = control.selectionStart ?? control.value.length;
    const digitsBeforeCaret = countLetterDigits(
      control.value.slice(0, caret),
    );
    const typedDigits = typeof native.data === "string" &&
      /^\d+$/.test(toLatinDigits(native.data));
    const deleting = (native.inputType ?? "").startsWith("delete");
    const raw = typedDigits || deleting
      ? control.value.replaceAll("٬", "")
      : control.value;
    applyAmount(row.id, letterCurrencyDigits(raw), digitsBeforeCaret, deleting);
  };

  const handleAmountPaste = (
    event: ClipboardEvent<HTMLInputElement>,
    row: LetterRow,
  ) => {
    const control = event.currentTarget;
    event.preventDefault();
    const start = countLetterDigits(
      control.value.slice(0, control.selectionStart ?? 0),
    );
    const end = countLetterDigits(
      control.value.slice(0, control.selectionEnd ?? 0),
    );
    const pasted = letterCurrencyDigits(event.clipboardData.getData("text/plain"));
    const next = pasted
      ? row.amount.slice(0, start) + pasted + row.amount.slice(end)
      : null;
    applyAmount(row.id, next, start + (pasted?.length ?? 0));
  };

  const handleQuantityChange = (
    event: ChangeEvent<HTMLInputElement>,
    row: LetterRow,
  ) => {
    const control = event.currentTarget;
    const caret = control.selectionStart ?? control.value.length;
    const token = `${row.id}:quantity`;
    const proposed = normalizeLetterQuantity(control.value);
    touch(token);
    if (/^\d*(?:\.\d*)?$/.test(proposed)) {
      setRejected((current) => withoutItem(current, token));
      patchRow(row.id, (current) => ({ ...current, quantity: proposed }));
    } else {
      setRejected((current) =>
        new Map(current).set(token, LETTER_QUANTITY_INPUT_ERROR)
      );
    }
    pendingQuantityCaret.current = { rowId: row.id, caret };
  };

  const handleRowBlur = (row: LetterRow, key: LetterRowKey) => {
    touch(`${row.id}:${key}`);
    if (key === "quantity" && validLetterQuantity(row.quantity)) {
      const canonical = canonicalLetterQuantity(row.quantity);
      if (canonical !== row.quantity) {
        patchRow(row.id, (current) => ({ ...current, quantity: canonical }));
      }
    }
  };

  const addRow = () => {
    const row = letterMakeRow();
    setDraft({ ...draft, rows: [...draft.rows, row] });
    pendingRowFocus.current = row.id;
  };

  const confirmRemoveRow = () => {
    if (!deleteRow) {
      setDeleteRowId(null);
      return;
    }
    const index = deleteIndex;
    const tokens = ROW_KEYS.map((key) => `${deleteRow.id}:${key}`);
    setTouched((current) => {
      const next = new Set(current);
      tokens.forEach((token) => next.delete(token));
      return next;
    });
    setRejected((current) => {
      const next = new Map(current);
      tokens.forEach((token) => next.delete(token));
      return next;
    });
    const remaining = draft.rows.filter((row) => row.id !== deleteRow.id);
    setDraft({ ...draft, rows: remaining });
    setDeleteRowId(null);
    const next = remaining[Math.min(index, remaining.length - 1)];
    pendingRowFocus.current = next ? next.id : "__add__";
    toast.success(LETTER_NOTICES.rowRemoved);
  };

  const resetSummary = () => {
    setDraft((current) =>
      current
        ? { ...current, fields: { ...current.fields, damageSummary: null } }
        : current
    );
    damageSummaryRef.current?.focus();
  };

  const cellError = (row: LetterRow, key: LetterRowKey): string => {
    const token = `${row.id}:${key}`;
    const rejectedMessage = rejected.get(token);
    if (rejectedMessage) return rejectedMessage;
    if (!attemptedOutput && !touched.has(token)) return "";
    return letterRowProblem(row, key);
  };

  const renderField = (field: LetterFieldDef): ReactNode => {
    const id = `insurance-${field.key}`;
    const description = field.hint
      ? `${id}-hint ${id}-error`
      : `${id}-error`;
    const error = attemptedOutput || touched.has(field.key)
      ? data.fieldErrors.get(field.key) ?? ""
      : "";
    const invalid = Boolean(error);
    const value = letterDisplayValue(draft, field.key, info);
    const common = {
      id,
      "data-letter-field": field.key,
      "aria-describedby": description,
      "aria-invalid": invalid ? ("true" as const) : undefined,
      "aria-required": field.empty ? ("true" as const) : undefined,
    };
    let control: ReactNode;
    if (field.key === "bank") {
      control = (
        <select
          {...common}
          className="insurance-input"
          value={draft.fields.bank}
          onChange={(event) => {
            const next = event.target.value;
            if (!Object.hasOwn(LETTER_BANK_ACCOUNTS, next)) return;
            touch("bank");
            patchField("bank", next);
          }}
        >
          {Object.entries(LETTER_BANK_ACCOUNTS).map(([bankId, account]) => (
            <option key={bankId} value={bankId}>
              {account.name}
            </option>
          ))}
        </select>
      );
    } else if (field.key === "issueDate") {
      control = (
        <LetterCalendar
          id={id}
          value={draft.fields.issueDate}
          invalid={invalid}
          describedBy={description}
          onPick={(date) => {
            touch("issueDate");
            patchField("issueDate", date);
          }}
        />
      );
    } else if (field.rows) {
      control = (
        <textarea
          {...common}
          className="insurance-input"
          rows={field.rows}
          dir={field.dir}
          value={value}
          placeholder={field.key === "event" && !value && info.stamp
            ? info.stamp
            : undefined}
          onChange={(event) => handleFieldChange(field, event.target.value)}
          onBlur={() => handleFieldBlur(field)}
        />
      );
    } else {
      control = (
        <input
          {...common}
          ref={field.key === "damageSummary" ? damageSummaryRef : undefined}
          type="text"
          className="insurance-input"
          dir={field.dir}
          inputMode={field.mode}
          autoComplete="off"
          value={value}
          onChange={(event) => handleFieldChange(field, event.target.value)}
          onBlur={() => handleFieldBlur(field)}
        />
      );
    }
    return (
      <div
        key={field.key}
        className={`insurance-field${field.rows || field.wide ? " wide" : ""}`}
      >
        <label htmlFor={id}>
          <span>
            {field.label}
            {field.empty
              ? (
                <>
                  {" "}
                  <b className="insurance-required" aria-hidden="true">*</b>
                </>
              )
              : field.key === "branch" || field.key === "attachments"
              ? (
                <>
                  {" "}
                  <small>(اختیاری)</small>
                </>
              )
              : null}
          </span>
        </label>
        {control}
        {field.hint && <small id={`${id}-hint`}>{field.hint}</small>}
        <small id={`${id}-error`} className="insurance-field-error">
          {error}
        </small>
        {field.key === "damageSummary" &&
          draft.fields.damageSummary !== null && (
          <Button
            variant="neutral"
            size="sm"
            className="insurance-reset-text"
            onClick={resetSummary}
          >
            بازگردانی شرح از گزارش
          </Button>
        )}
      </div>
    );
  };

  return (
    <div className="insurance-page" ref={pageRef}>
      <style>{LETTER_CSS}</style>
      <header className="insurance-head">
        <div className="insurance-title-row">
          <Button
            variant="neutral"
            size="sm"
            className="insurance-back"
            onClick={requestBack}
          >
            {fromIndex ? "بازگشت به نامه‌های بیمه" : "بازگشت به گزارش"}
          </Button>
          <h1>تهیه نامه بیمه</h1>
          <div className="insurance-heading">
            <bdi dir="ltr">{info.reportNumber || "—"}</bdi>
            <span
              className="insurance-draft-state"
              role="status"
              data-tone={draftStateTone}
            >
              {draftStateText}
            </span>
          </div>
        </div>
        <div className="insurance-actions" aria-label="عملیات نامه">
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              persist();
            }}
          >
            ذخیره پیش‌نویس
          </Button>
          <Button
            variant="secondary"
            size="md"
            loading={printing}
            disabled={exporting}
            onClick={() => void handlePrint()}
          >
            پیش‌نمایش / چاپ نامه
          </Button>
          <Button
            variant="secondary"
            size="md"
            loading={exporting}
            disabled={printing}
            onClick={() => void handleWord()}
          >
            دانلود Word
          </Button>
        </div>
      </header>

      {loadNotice && (
        <div className="insurance-notice" data-tone="amber">
          {loadNotice}
        </div>
      )}

      <section className="insurance-panel" aria-labelledby="letter-source-title">
        <div className="insurance-panel-head">
          <div>
            <h2 id="letter-source-title">خلاصه گزارش مبدأ</h2>
          </div>
          <Button variant="neutral" size="sm" onClick={jumpToTable}>
            رفتن به جدول خسارت
          </Button>
        </div>
        <div className="insurance-panel-body">
          <dl className="insurance-summary">
            <div>
              <dt>شناسه گزارش</dt>
              <dd>
                <bdi dir="ltr">{info.reportNumber || "—"}</bdi>
              </dd>
            </div>
            <div>
              <dt>نوع گزارش</dt>
              <dd>
                {info.type || "—"}
                {info.cause && <small>{info.cause}</small>}
              </dd>
            </div>
            <div>
              <dt>زمان واقعه</dt>
              <dd>{occurred ? <bdi dir="ltr">{occurred}</bdi> : "—"}</dd>
            </div>
            <div>
              <dt>موقعیت</dt>
              <dd>{info.place || "—"}</dd>
            </div>
          </dl>
        </div>
      </section>

      {sourceWarning && (
        <div className="insurance-notice" data-tone="amber">
          خسارت ثبت شده است و فهرست اقلام کامل نیست. اقلام یا مشخصات کسری را در
          جدول نامه تکمیل کنید.
        </div>
      )}

      {attemptedOutput && !data.ready && (
        <div
          className="insurance-notice insurance-validation"
          data-tone="amber"
          role="alert"
        >
          {letterValidationMessage(data, draft.rows.length)}
        </div>
      )}

      <div className="insurance-columns">
        <section
          className="insurance-panel"
          aria-labelledby="letter-form-title"
        >
          <div className="insurance-panel-head">
            <div>
              <h2 id="letter-form-title">اطلاعات و متن نامه</h2>
            </div>
          </div>
          <div className="insurance-panel-body insurance-fields">
            {LETTER_FIELD_GROUPS.map((group) => (
              <section className="insurance-field-group" key={group.title}>
                <h3>{group.title}</h3>
                <div className="insurance-field-grid">
                  {group.fields.map((field) => renderField(field))}
                </div>
              </section>
            ))}
          </div>
        </section>

        <section
          className="insurance-panel insurance-preview"
          aria-labelledby="letter-preview-title"
        >
          <div className="insurance-panel-head insurance-preview-head">
            <div className="insurance-preview-head">
              <h2 id="letter-preview-title">پیش‌نمایش زنده</h2>
              <small dir="ltr">A4</small>
            </div>
            <span
              className="insurance-preview-state"
              role="status"
              data-tone={data.ready ? "green" : "amber"}
            >
              {data.ready ? "آماده خروجی" : "نیازمند تکمیل"}
            </span>
          </div>
          {fontState === "missing" && (
            <div
              className="insurance-notice insurance-panel-notice"
              data-tone="amber"
              role="status"
            >
              {LETTER_FONT_MISSING_MESSAGE}
            </div>
          )}
          <div
            className="insurance-preview-well"
            tabIndex={0}
            role="region"
            aria-label="پیش‌نمایش نامه و جدول خسارت"
          >
            <div
              className="insurance-paper-frame"
              dangerouslySetInnerHTML={{ __html: markup }}
            />
          </div>
        </section>
      </div>

      <section
        className="insurance-panel insurance-items"
        id="insurance-items"
        ref={itemsRef}
        aria-labelledby="letter-items-title"
      >
        <div className="insurance-panel-head">
          <div>
            <h2 id="letter-items-title" tabIndex={-1} ref={itemsTitleRef}>
              جدول خسارت نامه
            </h2>
            <p>مبلغ کل هر ردیف را به ریال وارد کنید.</p>
          </div>
          <Button
            id="letter-add-row"
            variant="secondary"
            size="sm"
            onClick={addRow}
          >
            افزودن ردیف
          </Button>
        </div>
        <table
          className="insurance-editor-table"
          role="table"
          aria-label="جدول قابل ویرایش خسارت"
        >
          <colgroup>
            <col style={{ width: "10%" }} />
            <col style={{ width: "34%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "23%" }} />
            <col style={{ width: "7%" }} />
          </colgroup>
          <thead>
            <tr>
              {[...LETTER_COLUMN_TITLES, "عملیات"].map((title) => (
                <th scope="col" key={title}>
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.rows.map((row, index) => {
              const number = toPersianDigits(index + 1);
              return (
                <tr key={row.id} data-letter-row={row.id}>
                  <td className="insurance-row-number">
                    <div className="insurance-row-id">
                      <span>{number}</span>
                      <span
                        className="insurance-row-badge"
                        data-kind={row.fromReport ? "report" : "manual"}
                      >
                        {row.fromReport ? "گزارش گشت" : "دستی"}
                      </span>
                    </div>
                  </td>
                  {ROW_KEYS.map((key) => {
                    const fieldId = `letter-row-${row.id}-${key}`;
                    const title = LETTER_ROW_FIELDS[key];
                    const numeric = key === "quantity" || key === "amount";
                    const error = cellError(row, key);
                    const needsReview = key === "amount" && letterNeedsReview(row);
                    const describedBy = needsReview
                      ? `${fieldId}-error ${fieldId}-review`
                      : `${fieldId}-error`;
                    const shown = key === "quantity"
                      ? showLetterQuantity(row.quantity)
                      : key === "amount"
                      ? (positiveLetterAmount(row.amount)
                        ? showLetterMoney(row.amount)
                        : "")
                      : row[key];
                    return (
                      <td className={`insurance-row-${key}`} key={key}>
                        <label
                          htmlFor={fieldId}
                          className="insurance-cell-label"
                          aria-hidden="true"
                        >
                          {title}
                        </label>
                        <input
                          id={fieldId}
                          ref={key === "description"
                            ? (element) => {
                              if (element) {
                                descriptionRefs.current.set(row.id, element);
                              } else {
                                descriptionRefs.current.delete(row.id);
                              }
                            }
                            : key === "amount"
                            ? (element) => {
                              if (element) {
                                amountRefs.current.set(row.id, element);
                              } else {
                                amountRefs.current.delete(row.id);
                              }
                            }
                            : key === "quantity"
                            ? (element) => {
                              if (element) {
                                quantityRefs.current.set(row.id, element);
                              } else {
                                quantityRefs.current.delete(row.id);
                              }
                            }
                            : undefined}
                          type="text"
                          className={`insurance-input${
                            numeric ? " insurance-number-input" : ""
                          }`}
                          dir={numeric ? "ltr" : undefined}
                          inputMode={key === "amount"
                            ? "numeric"
                            : key === "quantity"
                            ? "decimal"
                            : undefined}
                          autoComplete="off"
                          aria-label={`${title}، ردیف ${number}`}
                          aria-required="true"
                          aria-describedby={describedBy}
                          aria-invalid={error ? "true" : undefined}
                          data-letter-row-field={key}
                          value={shown}
                          onChange={(event) => {
                            if (key === "amount") {
                              handleAmountChange(event, row);
                            } else if (key === "quantity") {
                              handleQuantityChange(event, row);
                            } else {
                              const next = event.target.value;
                              touch(`${row.id}:${key}`);
                              patchRow(row.id, (current) => {
                                const updated: LetterRow = { ...current };
                                if (key === "description") {
                                  updated.description = next;
                                } else {
                                  updated.unit = next;
                                }
                                return updated;
                              });
                            }
                          }}
                          onPaste={key === "amount"
                            ? (event) => handleAmountPaste(event, row)
                            : undefined}
                          onBlur={() => handleRowBlur(row, key)}
                        />
                        <small
                          id={`${fieldId}-error`}
                          className="insurance-cell-error"
                        >
                          {error}
                        </small>
                        {needsReview && (
                          <small
                            id={`${fieldId}-review`}
                            className="insurance-review-amount"
                          >
                            {LETTER_ROW_REVIEW_WARNING}
                          </small>
                        )}
                      </td>
                    );
                  })}
                  <td className="insurance-row-operation">
                    <button
                      type="button"
                      className="insurance-row-delete"
                      title={`حذف ردیف ${number}`}
                      aria-label={`حذف ردیف ${number}`}
                      onClick={() => setDeleteRowId(row.id)}
                    >
                      حذف
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {draft.rows.length === 0 && (
          <p className="insurance-empty-rows">
            برای تکمیل جدول، یک ردیف خسارت اضافه کنید.
          </p>
        )}
        <div className="insurance-table-foot">
          <span className="insurance-muted">
            {toPersianDigits(draft.rows.length)} ردیف
          </span>
          <div
            className="insurance-total"
            data-tone={data.tableReady ? "green" : "amber"}
            role="status"
          >
            <small>{letter.totalLabel}</small>
            <strong>{letter.amount}</strong>
            <small>ریال</small>
          </div>
        </div>
      </section>

      <DarkModal
        isOpen={Boolean(deleteRow)}
        title="حذف ردیف خسارت"
        onClose={() => setDeleteRowId(null)}
        footer={
          <>
            <Button variant="neutral" onClick={() => setDeleteRowId(null)}>
              انصراف
            </Button>
            <Button variant="danger" onClick={confirmRemoveRow}>
              حذف ردیف
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-fg-muted">
          {`${
            deleteRow?.description.trim() || `ردیف ${toPersianDigits(deleteIndex + 1)}`
          } از پیش‌نویس نامه حذف شود؟`}
        </p>
      </DarkModal>

      <DarkModal
        isOpen={leaveOpen}
        title="تغییرات ذخیره نشده"
        onClose={() => setLeaveOpen(false)}
        footer={
          <>
            <Button variant="neutral" onClick={() => setLeaveOpen(false)}>
              انصراف
            </Button>
            <Button variant="warning" onClick={leaveWithoutSaving}>
              خروج بدون ذخیره
            </Button>
            <Button variant="primary" onClick={saveAndLeave}>
              ذخیره و خروج
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-fg-muted">
          تغییرات نامه ذخیره نشده است. می‌توانید تغییرات را ذخیره کنید یا خروج
          بدون ذخیره را انتخاب کنید.
        </p>
      </DarkModal>
    </div>
  );
}
