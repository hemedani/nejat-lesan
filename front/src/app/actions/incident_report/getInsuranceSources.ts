"use server";

import { fetchAdminCaseState } from "@/app/actions/incident_report/admin";
import { fetchOversightList } from "@/app/actions/incident_report/getOversightList";
import { fetchReportDetail } from "@/app/actions/incident_report/getReportDetail";
import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";
import { getPatrolErrorMessage } from "@/utils/api-response";
import {
  letterCanOpen,
  letterReportNumber,
  letterSourceInfo,
  normalizeLetterIds,
} from "@/utils/review-letter";

export type InsuranceSourceResult = {
  id: string;
  source?: ReportSource;
  report?: ReportDetailDoc;
  error?: string;
};

const ARCHIVED_SOURCE_ERROR =
  "این گزارش بایگانی شده و در نامه بیمه قابل استفاده نیست.";

/**
 * Archived reports are excluded from the oversight pipeline, but a direct
 * letter URL could still name one. The case-state act is admin-only, so a
 * non-admin lookup failure simply falls through: the detail read already
 * refuses archived reports for them.
 */
const isArchivedSource = async (
  id: string,
  source: ReportSource,
): Promise<boolean> => {
  try {
    const state = await fetchAdminCaseState({ _id: id, source });
    return state.archived;
  } catch {
    return false;
  }
};

export type InsuranceEligibleSource = {
  id: string;
  source: ReportSource;
  reportNumber: string;
  type: string;
  reviewStatus: string;
  occurredAt?: string;
};

/**
 * Load the saved report documents that make up one letter.
 *
 * A report id does not say which collection it lives in, so each id is tried in
 * `accident` first and `incident_report` second. The response keeps per-id
 * failures instead of throwing the whole batch away: the editor decides whether
 * a missing source means "return to archive" or "show the error".
 */
export async function fetchInsuranceSources(
  ids: string[],
): Promise<{ sources: InsuranceSourceResult[] }> {
  const unique = normalizeLetterIds(ids);
  const sources = await Promise.all(
    unique.map(async (id): Promise<InsuranceSourceResult> => {
      try {
        const report = await fetchReportDetail(id, "accident");
        if (await isArchivedSource(id, "accident")) {
          return { id, error: ARCHIVED_SOURCE_ERROR };
        }
        return { id, source: "accident", report };
      } catch {
        try {
          const report = await fetchReportDetail(id, "incident_report");
          if (await isArchivedSource(id, "incident_report")) {
            return { id, error: ARCHIVED_SOURCE_ERROR };
          }
          return { id, source: "incident_report", report };
        } catch (cause) {
          return { id, error: getPatrolErrorMessage(cause) };
        }
      }
    }),
  );
  return { sources };
}

/**
 * Approved/completed reports that can open the internal multi-source letter
 * route. The list row does not carry damage items, so eligibility is checked on
 * each loaded report; details are fetched in small batches to avoid a burst of
 * parallel reads.
 */
export async function fetchInsuranceEligibleSources(): Promise<{
  sources: InsuranceEligibleSource[];
  total: number;
}> {
  const list = await fetchOversightList({
    reviewStatus: ["approved", "completed"],
    limit: 100,
    sort: "newest",
  });
  const rows = list.rows;
  const results: InsuranceEligibleSource[] = [];
  const batchSize = 8;
  for (let index = 0; index < rows.length; index += batchSize) {
    const batch = rows.slice(index, index + batchSize);
    const checked = await Promise.all(
      batch.map(async (row): Promise<InsuranceEligibleSource | null> => {
        try {
          const report = await fetchReportDetail(row._id, row.source);
          if (!letterCanOpen(report, row.source)) return null;
          const info = letterSourceInfo(report, row.source);
          return {
            id: row._id,
            source: row.source,
            reportNumber: letterReportNumber(report),
            type: info.type,
            reviewStatus: report.review_status ?? "",
            occurredAt: info.occurredAt || undefined,
          };
        } catch {
          return null;
        }
      }),
    );
    for (const item of checked) {
      if (item) results.push(item);
    }
  }
  return { sources: results, total: list.total };
}
