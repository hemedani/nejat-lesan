"use server";
import { AUTH_COOKIE } from "@/utils/auth-constants";

import { cookies } from "next/headers";
import { AppApi } from "@/services/api";
import { unwrapApiResponse } from "@/utils/api-response";
import type { ReqType } from "@/types/declarations/selectInp";
import type {
  AdminArchiveRow,
  AdminAuditEvent,
  AdminCaseState,
  AdminListItem,
  AdminListKey,
  AdminNumbering,
  AdminUser,
} from "@/utils/review-admin";
import { ADMIN_NUMBERING_DEFAULTS } from "@/utils/review-admin";

type Acts = ReqType["main"]["incident_report"];

export type AdminArchiveResult = {
  archived: boolean;
  reason?: string;
  by?: string;
  at?: string;
};

export type AdminNumberSuggestion = {
  current: string;
  proposal: string;
  sequence: number;
  numbering: AdminNumbering;
};

export type AdminRenumberResult = {
  number: string;
  numbering: AdminNumbering;
};

/**
 * Server actions for the superadmin surface (FR-019/FR-020).
 *
 * Every act lives on `incident_report` and is gated to Manager/Ghost by the
 * backend's `grantAccess`; the wrappers only carry the session token and
 * unwrap the response so a refusal surfaces as the backend's Persian message
 * (mapped by `getPatrolErrorMessage`).
 */

export async function fetchAdminUsers(): Promise<AdminUser[]> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "getAdminUsers",
      details: { set: {}, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<{ users?: AdminUser[] } | undefined>(response);
  return body?.users ?? [];
}

export async function saveAdminUser(
  set: Acts["adminSaveUser"]["set"],
): Promise<AdminUser | undefined> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "adminSaveUser",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<{ user?: AdminUser } | undefined>(response);
  return body?.user;
}

export async function fetchAdminLists(): Promise<
  Record<AdminListKey, AdminListItem[]>
> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "getAdminLists",
      details: { set: {}, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<
    { lists?: Partial<Record<AdminListKey, AdminListItem[]>> } | undefined
  >(response);
  return {
    collision: body?.lists?.collision ?? [],
    equipment: body?.lists?.equipment ?? [],
    vehicle: body?.lists?.vehicle ?? [],
  };
}

export async function saveAdminListItem(
  set: Acts["adminSaveListItem"]["set"],
): Promise<AdminListItem | undefined> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "adminSaveListItem",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<{ item?: AdminListItem } | undefined>(response);
  return body?.item;
}

export async function fetchAdminNumbering(): Promise<AdminNumbering> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "getAdminNumbering",
      details: { set: {}, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<{ numbering?: AdminNumbering } | undefined>(
    response,
  );
  return body?.numbering ?? ADMIN_NUMBERING_DEFAULTS;
}

export async function saveAdminNumbering(
  set: Acts["saveAdminNumbering"]["set"],
): Promise<AdminNumbering> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "saveAdminNumbering",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<{ numbering?: AdminNumbering } | undefined>(
    response,
  );
  return body?.numbering ?? ADMIN_NUMBERING_DEFAULTS;
}

export async function fetchAdminArchive(): Promise<AdminArchiveRow[]> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "getAdminArchive",
      details: { set: {}, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<{ reports?: AdminArchiveRow[] } | undefined>(
    response,
  );
  return body?.reports ?? [];
}

export async function fetchAdminCaseState(
  set: Acts["getAdminCaseState"]["set"],
): Promise<AdminCaseState> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "getAdminCaseState",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<AdminCaseState | undefined>(response);
  return {
    archived: Boolean(body?.archived),
    archive: body?.archive ?? null,
  };
}

export async function archiveReport(
  set: Acts["archiveReport"]["set"],
): Promise<AdminArchiveResult> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "archiveReport",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<AdminArchiveResult | undefined>(response);
  return {
    archived: Boolean(body?.archived),
    reason: body?.reason,
    by: body?.by,
    at: body?.at,
  };
}

export async function restoreReport(
  set: Acts["restoreReport"]["set"],
): Promise<AdminArchiveResult> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "restoreReport",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<AdminArchiveResult | undefined>(response);
  return {
    archived: Boolean(body?.archived),
    reason: body?.reason,
    by: body?.by,
    at: body?.at,
  };
}

export async function suggestReportNumber(
  set: Acts["suggestReportNumber"]["set"],
): Promise<AdminNumberSuggestion> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "suggestReportNumber",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<AdminNumberSuggestion | undefined>(response);
  return body as AdminNumberSuggestion;
}

export async function renumberReport(
  set: Acts["renumberReport"]["set"],
): Promise<AdminRenumberResult> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "renumberReport",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<AdminRenumberResult | undefined>(response);
  return body as AdminRenumberResult;
}

export async function fetchAdminAudit(
  set: Acts["getAdminAudit"]["set"] = {},
): Promise<AdminAuditEvent[]> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "getAdminAudit",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<{ events?: AdminAuditEvent[] } | undefined>(
    response,
  );
  return body?.events ?? [];
}

export async function annotateAdminAudit(
  set: Acts["annotateAdminAudit"]["set"],
): Promise<{ ok: boolean }> {
  const token = (await cookies()).get(AUTH_COOKIE);
  const response = await AppApi().send(
    {
      service: "main",
      model: "incident_report",
      act: "annotateAdminAudit",
      details: { set, get: {} },
    },
    { token: token?.value },
  );
  const body = unwrapApiResponse<{ ok?: boolean } | undefined>(response);
  return { ok: Boolean(body?.ok) };
}
