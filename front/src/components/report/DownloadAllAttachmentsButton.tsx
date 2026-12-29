"use client";

import { useState } from "react";
import { Button } from "@/components/atoms/Button";
import type { AttachmentDto } from "@/types/report-detail";
import { downloadAttachmentsZip } from "@/services/attachment-download";

/**
 * Downloads every attachment of a report as a single ZIP archive.
 *
 * Renders nothing when the report has no files, so callers can drop it into a
 * header unconditionally.
 */
export function DownloadAllAttachmentsButton({
  attachments,
  archiveName,
}: {
  attachments?: AttachmentDto[];
  archiveName?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const files = (attachments ?? []).filter((file) => file.name || file._id);
  if (!files.length) return null;

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await downloadAttachmentsZip(files, archiveName ?? "attachments.zip");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "دانلود مستندات ناموفق بود",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant="secondary"
        loading={busy}
        disabled={busy}
        onClick={() => void handleDownload()}
      >
        دانلود همه مستندات (ZIP)
      </Button>
      {error && <span className="text-[10px] text-rose-400">{error}</span>}
    </div>
  );
}
