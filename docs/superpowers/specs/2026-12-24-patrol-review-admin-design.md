# Patrol Review Center — Phase 6: Admin Management & Audit Design

**Spec:** `qa_docs/patrol_dashboard/Nejat_Freeway_Patrol_Center/Nejat_Freeway_Patrol_Center_SPEC.md` chapters 2, 3, 10, 15, 20–28, FR-019, FR-020, US-019/US-020, TC-019/TC-020, BR-022, BR-030, VR-017, VR-018, VR-019.
**Prototype:** `qa_docs/patrol_dashboard/Nejat_Freeway_Patrol_Center/Nejat_V52.html` (`adminView` 5678, `editUser` 6741, `editListItem` 6762, `saveNumbering` 6784, `suggestNumber` 6800, `renumberCase` 6812, `archiveCase` 6833, `annotateAudit` 6848, `caseAdminModal` 6868, `allAudit`/`matchingAudit`/`auditResults`/`auditView` 5363–5424, `exportAudit` 5731, `addSettingsAudit` 6738, `showDialog`/`reasonDialog` 5889–5917).

## Goal

Give the superadmin (Manager/Ghost) the management surface around the patrol review center:

- **FR-019 — Management operations:** soft-delete (archive) and restore a report with a mandatory reason, exceptional case renumbering, rejected-case handling, and the «مدیریت پرونده» modal on the case page. Every mutation records an audit event; archived reports leave the normal scope and are listed in the admin archive tab.
- **FR-020 — Management & audit:** `/patrol-manager/admin` with tabs for users & roles, base lists, numbering template, active cases and admin archive; `/patrol-manager/admin/history` with filters, 12-row pagination, event diff cards, audit-note annotation, CSV export (`Patrol_Audit.csv`) and case/global scope.

## Scope and constraints

- **Never change `back/models/*`.** Both report models have no soft-delete flag and no `rejected` review status; the user/base-list models have no active flag. Model-limited spec items are handled as follows:
  - **Archive/restore (WF-10):** stored as audit events in the existing `operation_log` model (`action` = «حذف منطقی گزارش» / «بازیابی گزارش», `entity_type` = `accident` | `incident_report`, `entity_id` = report id, `summary` = reason, `changes` = JSON diff, `actor` relation). The latest archive/restore event per report is its archive state. Archived reports are excluded from oversight list/stats/analysis/map pipelines, refused for normal detail reads to non-admins, locked for `reviewUpdate` and review transitions, and listed in the admin archive tab. The report document and its evidence remain intact and are retrievable by the superadmin.
  - **Rejected-case restore (WF-09):** the real review lifecycle is `submitted | under_review | returned | approved | completed` and has no `rejected` state; the admin surface shows an explicit unavailable notice instead of a fake action.
  - **Numbering template (VR-018):** no settings model exists. The current numbering is folded from the `operation_log` settings stream (`entity_type: "settings"`, `entity_id: "numbering"`, action «تنظیم شماره‌گذاری») over the defaults `{ damage: "22", crash: "21", defect: "32", next: 19 }` (spec chapter 10 seed). Every change is itself an audit event.
  - **Base-list active flag (VR-017):** `collision_type`, `equipment_damage` and `vehicle_type` only carry `name`. Collision is the canonical read-only list («فهرست نهایی»); equipment and vehicle items support add/rename with non-empty and normalised-unique validation, while the active flag is an explicit unavailable notice. List edits are written to the real base-list collections and recorded in the audit stream.
  - **User add:** creating a full user requires mandatory fields outside this tab (mobile, e-mail, password, …); the users tab edits the existing Manager/Ghost accounts (name, role, active) and points to the admin panel for creation.
- No new npm/Deno dependencies.
- All user-facing copy is Persian RTL. Backend throws Persian messages; frontend uses `getPatrolErrorMessage`/`unwrapApiResponse` (pass-through extended for admin messages).
- Route builders only: `patrolManagerRoutes.admin(tab?)`, `patrolManagerRoutes.adminHistory({ reportId?, source? })`; no hand-built `/patrol-manager/...` URLs in components.
- New components use theme tokens only (no hardcoded Tailwind colour utilities).
- Backend formatting follows `back/deno.json` (tabs, 80 columns). Regenerate `back/declarations/selectInp.ts` and copy it to `front/src/types/declarations/selectInp.ts` after act changes.
- DB-sharing Deno tests run one file at a time. Do not commit unless the user explicitly asks.

## Admin identity

`isAdminLevel(level)` is `Manager` or `Ghost` — the same levels that reach the patrol-manager panel and `grantAccess({ levels: ["Manager"] })` (Ghost is implicitly allowed). Every new backend act uses that gate.

## Backend acts (schema `incident_report`)

All new acts live under `back/src/incident_report/oversight/admin/`, are registered from `oversight/mod.ts`, use `preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })]`, and answer with `get: object({})`.

| Act | Input `set` | Behaviour / output |
| --- | --- | --- |
| `getAdminUsers` | `{}` | Manager/Ghost users `{ _id, first_name, last_name, level, is_active, personnel_code }` sorted by role then name. |
| `adminSaveUser` | `{ _id, first_name, last_name, level, is_active }` | Target must be a Manager/Ghost user. `first_name` non-empty («نام کاربر الزامی است.»); level must be Manager/Ghost; after applying the change every role present in the managed set keeps at least one active user («برای هر نقش دستکم یک کاربر فعال لازم است.»). Updates the user and logs «مدیریت کاربران» (`entity_type: "user"`, change path «کاربر», value `name · role · active`). Returns `{ user }`. |
| `getAdminLists` | `{}` | `{ lists: { collision, equipment, vehicle } }`; each item `{ _id, label }` from the real `collision_type` / `equipment_damage` / `vehicle_type` collections. |
| `adminSaveListItem` | `{ list, _id?, label }` | `list: "collision" | "equipment" | "vehicle"`. Collision refused («فهرست نهایی انواع برخورد قابل تغییر نیست.»). Label non-empty («مقدار فهرست الزامی است.»), normalised unique within the list («این مقدار قبلاً در فهرست ثبت شده است.»). Creates or renames the real base-list row and logs «مدیریت فهرست پایه» (`entity_type: "settings"`, `entity_id: "list:<list>"`, change path = list title). Returns `{ item }`. |
| `getAdminNumbering` | `{}` | `{ numbering }` folded from the settings audit stream over `DEFAULT_NUMBERING`. |
| `saveAdminNumbering` | `{ damage, crash, defect, next }` | Digits normalise to ASCII; each prefix exactly two digits («هر پیشوند باید دو رقمی باشد.»), prefixes distinct («پیشوند انواع گزارش باید متمایز باشد.»), next 1–99999 («شماره ترتیبی باید بین ۱ و ۹۹۹۹۹ باشد.»). Writes only changed keys as «تنظیم شماره‌گذاری» changes. Returns `{ numbering }`. |
| `getAdminArchive` | `{}` | Archived reports `{ _id, source, report_id, serial, group_title, review_status, reason, by, at }` newest first. |
| `getAdminCaseState` | `{ _id, source? }` | `{ archived, archive: { reason, by, at } | null }`. |
| `archiveReport` | `{ _id, source?, reason }` | Reason required («ثبت دلیل الزامی است.»); report must not already be archived («این گزارش پیشتر بایگانی‌شده است.»). Logs «حذف منطقی گزارش» with change `hidden: فعال → بایگانی‌شده` and note = reason. Returns `{ archived: true, reason, by, at }`. |
| `restoreReport` | `{ _id, source?, reason }` | Reason required; report must be archived («این گزارش بایگانی‌شده نیست.»). Logs «بازیابی گزارش» with `hidden: بایگانی‌شده → فعال`. Returns `{ archived: false, reason, by, at }`. |
| `suggestReportNumber` | `{ _id, source? }` | Archived report refused («گزارش بایگانی‌شده قابل شماره‌گذاری نیست.»). Returns `{ current, proposal, sequence, numbering }`; proposal = `<prefix>-<year>2256<seq padded 3>` where `year` is the report's Gregorian year and `seq` starts at `numbering.next`, skipping numbers already used by either collection or a previous renumber event. |
| `renumberReport` | `{ _id, source?, number, reason }` | Normalised number must match `^\d{2}-\d{7,15}$` and reason must be present («شماره معتبر و دلیل تغییر را وارد کنید.»); must differ from the current number and be unused by any report or previous renumber event («شماره جدید باید متمایز و یکتا باشد.»). Writes `report_id`, logs «اصلاح شماره گزارش» (`number: before → after`, note = reason), and when the number equals the suggestion bumps `numbering.next` to `sequence`. Returns `{ number, numbering }`. |
| `getAdminAudit` | `{ reportId?, source? }` | Audit events from the `operation_log` stream (with resolved actor names, report numbers and annotation notes) plus review-history events synthesised from the embedded `review_history` arrays (case-scoped: one report; global: up to 200 most recently updated reports per collection). Sorted newest first, capped at 1000. |
| `annotateAdminAudit` | `{ eventId, note, reportId?, source?, targetAction? }` | Note required («متن یادداشت الزامی است.»). Writes a «یادداشت ممیزی» log targeting the event (`changes[0].targetId`, path «یادداشت ممیزی», before = previous annotation or «—», after = note; summary = target action). Works for log events and synthesised review events. Returns `{ ok: true }`. |

### Shared pure policy (`back/src/shared/reviewAdminPolicy.ts`)

Exports constants/messages, digit normalisation, label normalisation, `isAdminLevel`, `reportTypeKey`, `normalizeNumberingInput`, `numberingChanges`, `applyNumberingChanges`, `suggestReportNumber`, `renumberError`, `archiveReasonError`, `userFormError`, `listItemError`, `adminRoleLabel`, `reviewHistoryActionLabel`.

`reportTypeKey(source, doc)`: `incident_report` → `defect`; accident with non-accident `incident_type` (`road_breakdown`/`road_obstacle`/`other`) → `defect`; accident with non-empty `facility_damage_dtos` or `equipment_damages` → `damage`; otherwise `crash`.

### Archived scope and guards

- `back/src/incident_report/oversight/admin/store.ts` owns `readAdminLogs`, `writeAdminLog`, `archiveStateFromLogs`, `archivedReportIds`, `withArchivedExclusion`, `currentNumbering`, `isReportArchived`, `resolveReport`, report labels/numbers.
- `getOversightList`, `getOversightStats`, `getOversightAnalysis` wrap the resolved scope with `withArchivedExclusion(scope, await archivedReportIds())`, so archived reports disappear from queue/archive/map/analysis and their counts.
- `accident.get` and `incident_report.get` exclude archived reports for non-admin viewers (scope keeps admin access to the archive tab's «مشاهده»).
- `accident.reviewUpdate`, `incident_report.reviewUpdate` refuse archived reports («این گزارش بایگانی‌شده است و قابل ویرایش نیست.»).
- `applyReviewTransition` returns `{ ok: false, error: "این گزارش بایگانی‌شده است" }` for archived reports.
- Archive state changes never delete the report document or its files, so the report and evidence remain retrievable.

## Audit event model

Every audit event returned by `getAdminAudit`:

```ts
type AdminAuditEvent = {
  id: string;              // operation_log id, or "<reportId>:review:<index>"
  action: string;          // Persian action title
  user: string;            // actor full name
  at: string;              // ISO instant
  note?: string;           // reason / note (summary for logs, reason for review entries)
  annotation?: string;     // latest annotation note targeting this event
  changes?: Array<{ path: string; before: string; after: string }>;
  settings?: boolean;      // true for settings-stream events (context badge «تنظیمات سامانه»)
  reportId?: string;
  reportNumber?: string;
  entityType?: string;
  entityId?: string;
};
```

Review-history actions map to Persian titles: `submitted` → «ارسال», `started_review` → «شروع بررسی», `returned` → «برگشت برای اصلاح», `resubmitted` → «ارسال مجدد», `approved` → «تأیید», `completed` → «تکمیل», `reopened` → «بازگشایی». Their note is the embedded `reason`.

## Frontend

### Routes, nav, pages

- `patrolManagerRoutes.admin(tab?)` → `/patrol-manager/admin` or `/patrol-manager/admin?tab=<tab>` (tabs: `users | lists | numbering | cases | archive`).
- `patrolManagerRoutes.adminHistory({ reportId?, source? })` → `/patrol-manager/admin/history` with `?reportId=...&source=...` when scoped.
- Sidebar `PATROL_MANAGER_NAV` gains a «مدیریت» section: «مدیریت سامانه» (`/patrol-manager/admin`, icon `shield`) and «سوابق تغییرات» (`/patrol-manager/admin/history`, icon `history` — new icon added to `panel-icons.tsx`).
- Pages: `front/src/app/patrol-manager/admin/page.tsx` and `admin/history/page.tsx` (client components wrapped in `Suspense` + `PageSkeleton`).

### Components (`front/src/components/patrol/admin/`)

- `AdminView.tsx` — access check (`isAdminLevel(userLevel)` else `RoleNotice` «دسترسی به مدیریت سامانه برای این نقش فعال نیست.»), header «مدیریت سامانه» / «تنظیمات و دسترسی‌های سوپرادمین», «سوابق تغییرات» link, tab bar synced with `?tab=`.
- `AdminUsersTab.tsx` — table نام/نقش/وضعیت/عملیات, edit modal (نام, نام خانوادگی, نقش Manager/Ghost, کاربر فعال), client-side `userEditError` + server errors, note that user creation is in the admin panel.
- `AdminListsTab.tsx` — list select (برخورد canonical read-only «فهرست نهایی»; تجهیزات; وسیله نقلیه), table عنوان/وضعیت/عملیات, add/edit modal with `listItemError`, active-flag unavailable notice.
- `AdminNumberingTab.tsx` — three prefix inputs + next sequence input, note «این قالب برای پیشنهاد شماره در اصلاح استثنایی پرونده استفاده می‌شود.», `normalizeAdminNumbering` validation, save.
- `AdminCasesTab.tsx` — active reports from `fetchOversightList` (page 1, limit 100): شماره/نوع/وضعیت/«مدیریت پرونده» link to the case page; rejected-restore unavailable notice.
- `AdminArchiveTab.tsx` — archived reports: شماره/علت بایگانی/ثبت‌کننده/زمان/«مشاهده» + «بازیابی» reason modal; empty state «گزارش بایگانی‌شده وجود ندارد.».
- `AdminHistoryView.tsx` — case-scoped or global audit view: filters (جست‌وجو, نوع عملیات, کاربر, از تاریخ, تا تاریخ, پاک‌کردن فیلتر تاریخچه), date warning, 12-row pagination, event cards with diff `<details>`, annotation, «یادداشت ممیزی» modal, «دریافت CSV» (`Patrol_Audit.csv`).
- `CaseAdminModal.tsx` — «مدیریت پرونده» modal on the case page: report number + status badge; archived → «بازیابی گزارش»; otherwise «اصلاح شماره» (prefilled suggestion, reason) + «بایگانی گزارش» (reason); link «تاریخچه تغییرات پرونده»; rejected-restore unavailable notice.

### Case page integration

- `patrol-manager/reports/[id]/page.tsx` loads `getAdminCaseState` for admin viewers; passes `archived`/`archiveInfo` to `ReviewCaseEditor`; skips auto-start review when archived; back link points to the admin archive tab when archived.
- `ReviewCaseEditor` gains `archived`/`archiveInfo` props: hides «تهیه نامه بیمه», disables editing/saving, shows archived notice, adds «مدیریت پرونده» button (admin only) opening `CaseAdminModal`.
- `ReportDetail` shows an archived notice in place of review actions when archived.
- `fetchInsuranceSources` skips archived sources (case state check) so an archived report cannot open a letter even by direct URL.

### Frontend pure module (`front/src/utils/review-admin.ts`)

Constants, types, validation helpers mirroring the backend policy (`normalizeAdminNumbering`, `numberingChanges`, `suggestReportNumber`, `renumberError`, `archiveReasonError`, `userEditError`, `listItemError`, `isAdminLevel`), audit helpers (`matchingAdminAudit`, `adminAuditActions`, `adminAuditUsers`, `auditDateWarning`, `paginateAdminAudit`, `adminAuditCsvRows`, `adminAuditCsvText`), and labels (`ADMIN_TAB_LABELS`, `ADMIN_ROLE_LABELS`, `ADMIN_AUDIT_CSV_HEADERS`, `ADMIN_AUDIT_PAGE_SIZE = 12`).

Audit filtering semantics (mirrors prototype `matchingAudit`): query is normalised and matched against action, user, note, annotation, report number and every change's path/before/after; action/user are exact when not «all»; Jalali from/to bounds are inclusive civil days (Tehran date of the event); invalid dates show «تاریخ شمسی را مانند ۱۴۰۵/۰۸/۲۸ وارد کنید.» and inverted bounds «بازه تاریخ وارونه است.».

CSV: header `[شماره گزارش، زمان، کاربر، عملیات، توضیحات، یادداشت ممیزی، فیلد، مقدار قبلی، مقدار جدید]`, one row per change (or a single row with six columns when an event has no changes), `\ufeff` BOM, `\r\n` line endings, every cell quoted with `"` doubling and formula-prefix guard (`'` for values starting `= + - @ tab CR`).

### Server actions (`front/src/app/actions/incident_report/admin.ts`)

One `"use server"` module calling the new acts with literal `model: "incident_report"` and `act: "<actName>"` strings, forwarding the auth cookie.

## Files

| File | Responsibility |
| --- | --- |
| `back/src/shared/reviewAdminPolicy.ts` | Pure admin policy/validation/numbering/audit helpers |
| `back/src/incident_report/oversight/admin/*` | Store helpers, act validators/functions, registration |
| `back/src/incident_report/oversight/{mod.ts,getOversightList,getOversightStats,getOversightAnalysis,reviewTransition}.ts` | Admin setup registration, archived exclusion/guards |
| `back/src/accident/get/get.fn.ts`, `back/src/incident_report/get/get.fn.ts` | Archived detail guard for non-admins |
| `back/src/accident/reviewUpdate/reviewUpdate.fn.ts`, `back/src/incident_report/reviewUpdate/reviewUpdate.fn.ts` | Archived edit lock |
| `back/test/review-admin-policy-test.ts`, `back/test/review-admin-test.ts`, `back/test/review_admin_env.ts` | Pure + DB tests |
| `front/src/utils/review-admin.ts` | Pure admin/audit helpers |
| `front/src/utils/patrol-manager-routes.ts`, `front/src/utils/panel-nav.ts`, `front/src/components/system/panel-icons.tsx` | Admin routes, nav section, history icon |
| `front/src/app/actions/incident_report/admin.ts` | Admin server actions |
| `front/src/components/patrol/admin/*` | Admin tabs, history view, case admin modal |
| `front/src/app/patrol-manager/admin/page.tsx`, `admin/history/page.tsx` | Route hosts |
| `front/src/components/patrol/editor/ReviewCaseEditor.tsx`, `front/src/components/patrol/ReportDetail.tsx`, `front/src/app/patrol-manager/reports/[id]/page.tsx` | Case-page admin modal + archived state |
| `front/src/app/actions/incident_report/getInsuranceSources.ts` | Skip archived sources |
| `front/src/utils/api-response.ts` | Admin message pass-through |
| `.workbuddy-ai/tools/review-admin-test.py`, `review-admin.test.mjs`, `panel-routing.test.mjs` | Frontend assertions |

## Known limitations (model-limited, shown as notices)

- No soft-delete field on report models: archive state is an audit-stream projection; reports are never deleted, so evidence stays retrievable.
- No `rejected` review status: rejected-case restore/reopen is unavailable.
- No settings model: numbering template and annotations live in the audit stream; current numbering is folded from it.
- No active flag on base-list models: list items can be added/renamed but not deactivated; collision list is canonical read-only.
- Users tab edits existing Manager/Ghost accounts only; full user creation stays in the admin panel.
- Audit global view synthesises review events from up to 200 recently updated reports per collection (log events are complete); the view caps at 1000 events before client-side filtering.
