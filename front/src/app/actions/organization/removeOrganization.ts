"use server";
import { AUTH_COOKIE } from "@/utils/auth-constants";

import { cookies } from "next/headers";
import { AppApi } from "@/services/api";
import type { ReqType } from "@/types/declarations/selectInp";

type Act = ReqType["main"]["organization"]["remove"];

/**
 * Delete an organization.
 *
 * `hardCascade` must be forwarded: `organization.remove` is level-gated and, like
 * every Lesan `deleteOne`, refuses to proceed while other schemas still point at
 * the document. Without the flag the call always fails with
 * «please clear below relations status before deletion: […]» for any organization
 * that has units, people, accidents or forms — which is all of them.
 */
export async function removeOrganization(request: {
  set: Pick<Act["set"], "_id" | "hardCascade">;
}) {
  const token = (await cookies()).get(AUTH_COOKIE);
  return AppApi().send(
    {
      service: "main",
      model: "organization",
      act: "remove",
      details: {
        set: request.set,
        get: { success: 1 } as never,
      },
    },
    { token: token?.value },
  );
}
