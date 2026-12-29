"use client";

import { useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Button } from "@/components/atoms/Button";
import {
  FileGlyph,
  href,
  mediaKind,
  useAttachmentLightbox,
} from "@/components/report/attachment-viewer";
import { Notice } from "@/components/patrol/ui";
import { DownloadAllAttachmentsButton } from "@/components/report/DownloadAllAttachmentsButton";
import { uploadReviewFile } from "@/services/review-files";
import { getPatrolErrorMessage } from "@/utils/api-response";
import { formatFileSize } from "@/utils/formatters";
import type { AttachmentDto } from "@/types/report-detail";

const ACCEPT = "image/*,video/*,.pdf,.json,.geojson";
const NO_FILE = "فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست";

export function AttachmentEditor({
  attachments,
  canEdit,
  onChange,
  onError,
}: {
  attachments: AttachmentDto[];
  canEdit: boolean;
  onChange: (attachments: AttachmentDto[]) => void;
  onError?: (message: string | null) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { show, lightbox } = useAttachmentLightbox();

  const reportError = (message: string | null) => {
    setError(message);
    onError?.(message);
  };

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || uploading || !canEdit) return;

    reportError(null);
    setUploading(true);
    const next = [...attachments];
    try {
      for (const file of files) {
        const uploaded = await uploadReviewFile(file);
        if (!uploaded?._id) throw new Error(NO_FILE);
        const entry: AttachmentDto = {
          _id: uploaded._id,
          name: uploaded.name ?? file.name,
          type: uploaded.type ?? file.type,
          size: uploaded.size ?? file.size,
          path: uploaded.path,
        };
        if (!next.some((item) => item._id === entry._id)) next.push(entry);
        onChange([...next]);
      }
    } catch (cause) {
      reportError(getPatrolErrorMessage(cause));
    } finally {
      setUploading(false);
    }
  };

  const remove = (file: AttachmentDto, index: number) => {
    if (!canEdit || uploading) return;
    const next = attachments.filter((item, itemIndex) => {
      if (file._id) return item._id !== file._id;
      if (file.name) return item.name !== file.name;
      return itemIndex !== index;
    });
    onChange(next);
  };

  return (
    <section
      className="rounded-2xl border border-line bg-surface/75 p-4"
      aria-busy={uploading}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-fg">
          مستندات
          <span className="mr-1 text-xs font-normal text-fg-muted">
            ({attachments.length.toLocaleString("fa-IR")})
          </span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <DownloadAllAttachmentsButton attachments={attachments} />
          {canEdit && (
            <>
              <input
                ref={inputRef}
                id={inputId}
                type="file"
                multiple
                accept={ACCEPT}
                className="hidden"
                disabled={uploading}
                onChange={(event) => void handleFiles(event)}
              />
              <Button
                size="sm"
                disabled={uploading}
                loading={uploading}
                onClick={() => inputRef.current?.click()}
              >
                افزودن فایل
              </Button>
            </>
          )}
        </div>
      </div>

      {uploading && (
        <p className="mb-3 text-xs text-fg-muted" role="status">
          در حال بارگذاری فایل‌ها...
        </p>
      )}

      {error && (
        <div className="mb-3">
          <Notice tone="rose">{error}</Notice>
        </div>
      )}

      {attachments.length ? (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {attachments.map((file, index) => {
            const image = mediaKind(file) === "image";
            const label = file.name || file._id || "سند";
            return (
              <article
                key={file._id ?? file.name ?? index}
                className="overflow-hidden rounded-xl border border-line bg-surface-sunken"
              >
                <button
                  type="button"
                  onClick={() => show(file)}
                  aria-label={`پیش‌نمایش ${label}`}
                  className="block w-full cursor-pointer"
                >
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={href(file)}
                      alt={label}
                      loading="lazy"
                      className="h-24 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-24 items-center justify-center text-fg-faint">
                      <FileGlyph />
                    </div>
                  )}
                </button>
                <div className="space-y-1 px-2 py-1.5">
                  <p
                    className="truncate text-[10px] text-fg-muted"
                    dir="ltr"
                    title={label}
                  >
                    {label}
                  </p>
                  {file.size != null && (
                    <p className="text-[9px] text-fg-faint">
                      {formatFileSize(file.size)}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => show(file)}
                      className="cursor-pointer text-[10px] text-brand-fg hover:underline"
                    >
                      پیش‌نمایش
                    </button>
                    {canEdit && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={uploading}
                        onClick={() => remove(file, index)}
                      >
                        حذف پیوند
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="mb-3 text-xs text-fg-faint">
          مستندی به این گزارش پیوست نشده است.
        </p>
      )}

      {lightbox}
    </section>
  );
}
