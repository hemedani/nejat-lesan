"use server";
import { AUTH_COOKIE } from "@/utils/auth-constants";

import { cookies } from "next/headers";
import { AppApi } from "@/services/api";
import { reviewUpdateProjection } from "@/services/patrol-projections";
import type { ReqType } from "@/types/declarations/selectInp";

type Request = ReqType["main"]["accident"]["reviewUpdate"];

export async function reviewUpdate(request: Request) {
  const token = (await cookies()).get(AUTH_COOKIE);
  return AppApi().send({ service: "main", model: "accident", act: "reviewUpdate", details: {
    set: request.set,
    get: { ...reviewUpdateProjection, ...request.get } as never,
  } }, { token: token?.value });
}
