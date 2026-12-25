"use client";

import { Button } from "@/components/atoms/Button";
import {
  buildReviewExportJson,
  buildReviewPrintHtml,
  reviewExportFilename,
} from "@/utils/review-export";
import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";

export function ReviewExportBar({
  report,
  source,
}: {
  report: ReportDetailDoc;
  source: ReportSource;
}) {
  const handlePrint = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.open();
    printWindow.document.write(buildReviewPrintHtml(source, report));
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  const handleExportJson = () => {
    const blob = new Blob([buildReviewExportJson(source, report)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = reviewExportFilename(source, report);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="neutral" size="sm" onClick={handlePrint}>
        چاپ نسخه ذخیره‌شده
      </Button>
      <Button variant="neutral" size="sm" onClick={handleExportJson}>
        خروجی JSON
      </Button>
    </div>
  );
}
