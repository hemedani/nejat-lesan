import type { ReportDetailDoc } from "@/types/report-detail";

const reasonText = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

export function shouldAutoStartReview(
  report: Pick<ReportDetailDoc, "review_status" | "sync_status">,
): boolean {
  const reviewStatus = report.review_status ?? "submitted";
  if (reviewStatus !== "submitted") return false;
  return report.sync_status === "synced" || report.sync_status === "queued";
}

export function caseNotice(
  report: Pick<
    ReportDetailDoc,
    "review_status" | "review_reason" | "sync_status" | "rejection_reason"
  >,
): { tone: "amber" | "rose"; message: string } | null {
  if (report.review_status === "returned") {
    const reason = reasonText(report.review_reason);
    if (reason) {
      return {
        tone: "amber",
        message: `گزارش برای اصلاح برگشت داده شده است: ${reason}`,
      };
    }
  }

  if (report.sync_status === "rejected") {
    const reason = reasonText(report.rejection_reason);
    if (reason) {
      return {
        tone: "rose",
        message: `همگام‌سازی گزارش رد شده است: ${reason}`,
      };
    }
  }

  return null;
}
