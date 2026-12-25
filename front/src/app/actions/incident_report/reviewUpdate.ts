"use server";
import { AUTH_COOKIE } from "@/utils/auth-constants";

import { cookies } from "next/headers";
import { AppApi } from "@/services/api";
import { reviewUpdateProjection } from "@/services/patrol-projections";
import type { ReqType } from "@/types/declarations/selectInp";

type Request = ReqType["main"]["incident_report"]["reviewUpdate"];

/** Managerial field/attachment edit of a single non-accident report. */
export async function reviewUpdateIncidentReport(request: Request) {
  const token = (await cookies()).get(AUTH_COOKIE);
  return AppApi().send({
    service: "main",
    model: "incident_report",
    act: "reviewUpdate",
    details: {
      set: request.set,
      get: { ...reviewUpdateProjection, ...request.get } as never,
    },
  }, { token: token?.value });
}
