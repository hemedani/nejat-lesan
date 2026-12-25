export type PatrolAdminTab =
  | "users"
  | "lists"
  | "numbering"
  | "cases"
  | "archive";

export const patrolManagerRoutes = {
  root: (): string => "/patrol-manager",
  queue: (): string => "/patrol-manager",
  archive: (): string => "/patrol-manager/archive",
  analysis: (): string => "/patrol-manager/analysis",
  map: (): string => "/patrol-manager/map",
  /** Superadmin surface (FR-019/FR-020): `?tab=` selects one of the five tabs. */
  admin: (tab?: PatrolAdminTab): string =>
    tab ? `/patrol-manager/admin?tab=${tab}` : "/patrol-manager/admin",
  /** Audit history view, optionally scoped to one case. */
  adminHistory: (
    options: { reportId?: string; source?: string } = {},
  ): string => {
    const params = new URLSearchParams();
    const reportId = String(options.reportId ?? "").trim();
    if (reportId) params.set("reportId", reportId);
    const source = String(options.source ?? "").trim();
    if (reportId && source) params.set("source", source);
    const query = params.toString();
    return `/patrol-manager/admin/history${query ? `?${query}` : ""}`;
  },
  /**
   * Internal multi-source insurance letter index.
   *
   * Deliberately absent from the sidebar (spec chapter 17): the operational path
   * is the case page's «تهیه نامه بیمه» button; this route stays reachable for
   * combining several reports.
   */
  letters: (): string => "/patrol-manager/letters",
  insuranceLetter: (ids: string[], from?: "letters"): string => {
    const unique = [
      ...new Set((ids ?? []).map((id) => String(id).trim()).filter(Boolean)),
    ].sort();
    if (!unique.length) return "/patrol-manager/letters";
    return `/patrol-manager/letters/${unique.join("+")}${
      from === "letters" ? "?from=letters" : ""
    }`;
  },
} as const;
