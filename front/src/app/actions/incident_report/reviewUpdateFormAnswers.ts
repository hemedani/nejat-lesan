"use server";
import { AUTH_COOKIE } from "@/utils/auth-constants";

import { cookies } from "next/headers";
import { AppApi } from "@/services/api";
import type { ReqType } from "@/types/declarations/selectInp";

type Request = ReqType["main"]["incident_report"]["reviewUpdateFormAnswers"];

const FORM_ANSWERS_PROJECTION = {
  _id: 1,
  updatedAt: 1,
  form_answers: 1,
  dynamic_answers: 1,
} as const;

export async function reviewUpdateIncidentReportFormAnswers(request: Request) {
  const token = (await cookies()).get(AUTH_COOKIE);
  return AppApi().send({
    service: "main",
    model: "incident_report",
    act: "reviewUpdateFormAnswers",
    details: {
      set: request.set,
      get: { ...FORM_ANSWERS_PROJECTION, ...request.get } as never,
    },
  }, { token: token?.value });
}
