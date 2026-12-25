"use server";
import { AUTH_COOKIE } from "@/utils/auth-constants";

import { cookies } from "next/headers";
import { AppApi } from "@/services/api";
import { unwrapApiResponse } from "@/utils/api-response";
import type { ReqType } from "@/types/declarations/selectInp";
import type {
  OversightAnalysisModel,
  OversightAnalysisRequest,
} from "@/services/report-sources";
import { emptyAnalysisModel } from "@/utils/review-analysis";

type Act = ReqType["main"]["incident_report"]["getOversightAnalysis"];

/**
 * The finished analysis model for one of the eight read-only analyses.
 *
 * Counts, chart values and table rows are built by the server; this action only
 * transports the filters and fills a complete fallback shape when the reply
 * carries no body. It never computes a count in the browser.
 */
export async function fetchOversightAnalysis(
  request: OversightAnalysisRequest,
): Promise<OversightAnalysisModel> {
  const token = (await cookies()).get(AUTH_COOKIE);

  const set: Act["set"] = {
    organizationId: request.organizationId,
    analysis: request.analysis,
    period: request.period,
    impact: request.impact,
    dateFrom: request.dateFrom,
    dateTo: request.dateTo,
    sendFrom: request.sendFrom,
    sendTo: request.sendTo,
    number: request.number,
    type: request.type,
    status: request.status,
    severity: request.severity,
    collision: request.collision,
    officerIds: request.officerIds,
    travelDirection: request.travelDirection,
    lighting: request.lighting,
    weather: request.weather,
    vehicle: request.vehicle,
    cargo: request.cargo,
    holidays: request.holidays,
  };

  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "getOversightAnalysis",
      details: { set, get: {} },
    },
    { token: token?.value },
  );

  const body = unwrapApiResponse<Partial<OversightAnalysisModel> | undefined>(
    response,
  );
  const fallback = emptyAnalysisModel(request.analysis);
  return {
    analysis: body?.analysis ?? fallback.analysis,
    total: body?.total ?? 0,
    empty: body?.empty ?? fallback.empty,
    kpis: body?.kpis ?? [],
    table: body?.table ?? fallback.table,
    chart: body?.chart ?? fallback.chart,
    periods: body?.periods ?? 0,
  };
}
