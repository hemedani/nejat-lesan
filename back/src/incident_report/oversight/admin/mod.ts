import { adminSaveListItemSetup } from "./adminSaveListItem/mod.ts";
import { adminSaveUserSetup } from "./adminSaveUser/mod.ts";
import { annotateAdminAuditSetup } from "./annotateAdminAudit/mod.ts";
import { archiveReportSetup } from "./archiveReport/mod.ts";
import { getAdminArchiveSetup } from "./getAdminArchive/mod.ts";
import { getAdminAuditSetup } from "./getAdminAudit/mod.ts";
import { getAdminCaseStateSetup } from "./getAdminCaseState/mod.ts";
import { getAdminListsSetup } from "./getAdminLists/mod.ts";
import { getAdminNumberingSetup } from "./getAdminNumbering/mod.ts";
import { getAdminUsersSetup } from "./getAdminUsers/mod.ts";
import { renumberReportSetup } from "./renumberReport/mod.ts";
import { restoreReportSetup } from "./restoreReport/mod.ts";
import { saveAdminNumberingSetup } from "./saveAdminNumbering/mod.ts";
import { suggestReportNumberSetup } from "./suggestReportNumber/mod.ts";

/**
 * The superadmin surface of the patrol review center (FR-019/FR-020).
 *
 * Every act is gated to Manager (Ghost passes `grantAccess` implicitly) and
 * lives on `incident_report` so the `incident_patrol` module gate applies
 * through the same wildcard as the rest of the oversight console.
 */
export const adminSetup = () => {
	getAdminUsersSetup();
	adminSaveUserSetup();
	getAdminListsSetup();
	adminSaveListItemSetup();
	getAdminNumberingSetup();
	saveAdminNumberingSetup();
	getAdminArchiveSetup();
	getAdminCaseStateSetup();
	archiveReportSetup();
	restoreReportSetup();
	suggestReportNumberSetup();
	renumberReportSetup();
	getAdminAuditSetup();
	annotateAdminAuditSetup();
};
