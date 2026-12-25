# Patrol Review Center — Phase 6: Admin Management & Audit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement FR-019 and FR-020: superadmin archive/restore, exceptional renumbering, case admin modal, admin management tabs (users/roles, base lists, numbering, active cases, admin archive) and the audit history view with filters, pagination, annotation and CSV export.

**Architecture:** A shared pure policy module (`back/src/shared/reviewAdminPolicy.ts`) owns validation, numbering math and audit-change shapes. New acts on `incident_report` (`back/src/incident_report/oversight/admin/`) read/write the existing `operation_log` model as the admin state/audit stream and the real user/base-list collections; oversight pipelines exclude archived reports and detail/edit/transition acts guard archived state. The frontend mirrors the pure rules in `front/src/utils/review-admin.ts`, calls the acts through `front/src/app/actions/incident_report/admin.ts`, and renders the admin tabs, history view and case modal with existing patrol UI primitives.

**Tech Stack:** Deno + Lesan acts + MongoDB, Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, existing `.workbuddy-ai/tools/` compile-and-assert tests and `back/test/` Deno tests.

**Spec:** `docs/superpowers/specs/2026-12-24-patrol-review-admin-design.md`; QA spec FR-019/FR-020, US-019/US-020, TC-019/TC-020, VR-017–VR-019; prototype `Nejat_V52.html` (`adminView` 5678, `archiveCase` 6833, `renumberCase` 6812, `auditView` 5402, `exportAudit` 5731).

## Global Constraints

- Never change `back/models/*`. Model-limited spec items become explicit unavailable notices (rejected restore, list active flag, user creation).
- No new npm/Deno dependencies.
- Persian RTL copy; backend errors Persian; frontend errors via `getPatrolErrorMessage`/`unwrapApiResponse`.
- Frontend 2-space indent; backend Deno formatting tabs/80 columns.
- Route builders only (`patrolManagerRoutes`); no hand-built `/patrol-manager/...` URLs in components.
- No hardcoded Tailwind colour utilities in new components; theme tokens / `tint-*` only.
- Regenerate `back/declarations/selectInp.ts` and copy to `front/src/types/declarations/selectInp.ts` after act changes.
- DB-sharing Deno tests run one file at a time.
- Do not commit unless the user explicitly asks after implementation.

## Roadmap

| Phase | Spec IDs | Status |
| --- | --- | --- |
| Phase 1–5 | FR-001–FR-018, FR-021–FR-034 | Complete |
| **Phase 6 — this plan** | FR-019, FR-020 | In progress |

## Review Focus

1. **Archive lifecycle:** reason mandatory, double-archive and restore-non-archived refused, audit change `hidden` before/after, archived reports vanish from list/stats/analysis/map and from non-admin detail, edits/transitions refused, admin archive tab lists them with reason/by/time and restore works.
2. **Renumbering:** format `^\d{2}-\d{7,15}$`, unique across both collections and previous renumbers, reason mandatory, suggestion uses current numbering + type prefix + report year and skips taken numbers, matching suggestion bumps `numbering.next`, audit event records before/after.
3. **Numbering rules:** two-digit prefixes, distinct, next 1–99999; Persian/Arabic digits accepted and normalised; only changed keys audited.
4. **User rule:** first name required; every role present in the Manager/Ghost set keeps at least one active user; role change and deactivation both enforced; audit change path «کاربر».
5. **List rules:** collision list read-only; label non-empty and normalised-unique; add/rename persists to the real base-list collection and audits.
6. **Audit view:** case scope only includes that report's events; global includes settings audit; filters (query/action/user/Jalali dates) + invalid/inverted warning; 12-row pagination; annotation creates a «یادداشت ممیزی» event and attaches the note; CSV columns/filename/BOM/formula guard.
7. **Access:** every admin act refuses non-admin levels (Patrol/OrgHead/UnitHead/Editor); the admin page shows the refusal notice for non-admin viewers.

---

## File Structure

**Backend (Tasks 1–3)**

| File | Responsibility |
| --- | --- |
| `back/src/shared/reviewAdminPolicy.ts` | Pure policy: messages, digits/label normalisation, numbering validation/fold/suggestion, renumber/archive/user/list errors, report type key, role/review labels |
| `back/src/incident_report/oversight/admin/store.ts` | Operation-log stream, archive state, archived ids/scope wrapper, numbering fold, report resolution/labels, report-number uniqueness |
| `back/src/incident_report/oversight/admin/<act>/{mod,*.val,*.fn}.ts` | Acts: `getAdminUsers`, `adminSaveUser`, `getAdminLists`, `adminSaveListItem`, `getAdminNumbering`, `saveAdminNumbering`, `getAdminArchive`, `getAdminCaseState`, `archiveReport`, `restoreReport`, `suggestReportNumber`, `renumberReport`, `getAdminAudit`, `annotateAdminAudit` |
| `back/src/incident_report/oversight/admin/mod.ts` | Registers all admin acts |
| `back/src/incident_report/oversight/{mod.ts,getOversightList/*.fn.ts,getOversightStats/*.fn.ts,getOversightAnalysis/*.fn.ts,reviewTransition.ts}` | Register admin setup; exclude archived scope; refuse archived transitions |
| `back/src/accident/get/get.fn.ts`, `back/src/incident_report/get/get.fn.ts`, `back/src/accident/reviewUpdate/reviewUpdate.fn.ts`, `back/src/incident_report/reviewUpdate/reviewUpdate.fn.ts` | Archived detail/edit guards |
| `back/test/review-admin-policy-test.ts`, `back/test/review-admin-test.ts`, `back/test/review_admin_env.ts` | Pure + DB tests |

**Frontend (Tasks 4–7)**

| File | Responsibility |
| --- | --- |
| `front/src/utils/review-admin.ts` | Pure admin validation/audit/CSV helpers + labels/types |
| `front/src/utils/api-response.ts` | Admin error pass-through |
| `front/src/utils/patrol-manager-routes.ts`, `front/src/utils/panel-nav.ts`, `front/src/components/system/panel-icons.tsx` | Routes, nav section, history icon |
| `front/src/app/actions/incident_report/admin.ts` | Admin server actions |
| `front/src/components/patrol/admin/{AdminView,AdminUsersTab,AdminListsTab,AdminNumberingTab,AdminCasesTab,AdminArchiveTab,AdminHistoryView,CaseAdminModal}.tsx` | Admin UI |
| `front/src/app/patrol-manager/admin/page.tsx`, `admin/history/page.tsx` | Route hosts |
| `front/src/components/patrol/editor/ReviewCaseEditor.tsx`, `front/src/components/patrol/ReportDetail.tsx`, `front/src/app/patrol-manager/reports/[id]/page.tsx` | Case-page admin modal + archived state |
| `front/src/app/actions/incident_report/getInsuranceSources.ts` | Skip archived sources |
| `.workbuddy-ai/tools/review-admin-test.py`, `review-admin.test.mjs`, `panel-routing.test.mjs` | Frontend assertions |

---

### Task 1: Backend pure admin policy + tests

**Files:** create `back/src/shared/reviewAdminPolicy.ts`, `back/test/review-admin-policy-test.ts`.

**Steps:**
- [ ] Implement constants/messages, `toAsciiDigits`, `normalizeAdminLabel`, `isAdminLevel`, `isAdminRoleLevel`, `adminRoleLabel`, `reportTypeKey`, `normalizeNumberingInput`, `numberingChanges`, `applyNumberingChanges`, `suggestReportNumber`, `renumberError`, `archiveReasonError`, `userFormError`, `listItemError`, `reviewHistoryActionLabel`.
- [ ] Test validation boundaries, numbering fold, suggestion skipping taken numbers, user last-active rule, label uniqueness, renumber format/uniqueness.

### Task 2: Backend admin store + acts + tests

**Files:** create `back/src/incident_report/oversight/admin/**`, `back/test/review_admin_env.ts`, `back/test/review-admin-test.ts`; modify `back/src/incident_report/oversight/mod.ts`.

**Steps:**
- [ ] Implement `store.ts` (log read/write, archive fold, archived ids + scope wrapper, numbering fold, report lookup, number uniqueness, audit event builder).
- [ ] Implement the 14 acts with validators and registration.
- [ ] Add DB tests: admin-only refusals; archive/restore guards, audit events, archive list/case state; renumber validation/duplicate/suggestion/bump/audit; numbering save; user save rule/audit; list save canonical/uniqueness/audit; audit events + annotation + scoped/global; list item persistence.

### Task 3: Archived scope + guards in existing backend acts

**Files:** modify `getOversightList.fn.ts`, `getOversightStats.fn.ts`, `getOversightAnalysis.fn.ts`, `reviewTransition.ts`, `accident/get/get.fn.ts`, `incident_report/get/get.fn.ts`, `accident/reviewUpdate/reviewUpdate.fn.ts`, `incident_report/reviewUpdate/reviewUpdate.fn.ts`.

**Steps:**
- [ ] Wrap resolved scope with archived exclusion in list/stats/analysis.
- [ ] Refuse archived detail for non-admins; refuse archived edit/transition for everyone.
- [ ] Extend DB tests to assert archived exclusion from list/stats/analysis and detail/edit/transition guards.
- [ ] Regenerate `back/declarations/selectInp.ts` and copy to `front/src/types/declarations/selectInp.ts`.

### Task 4: Frontend pure module + tests + error pass-through

**Files:** create `front/src/utils/review-admin.ts`, `.workbuddy-ai/tools/review-admin-test.py`, `review-admin.test.mjs`; modify `front/src/utils/api-response.ts`.

**Steps:**
- [ ] Implement the pure helpers and CSV generation.
- [ ] Compile with `tsc` (including `review-queue.ts`), rewrite `@/utils/review-queue`/`./review-queue` import, run assertions.
- [ ] Add admin messages to `getPatrolErrorMessage` pass-through.

### Task 5: Routes, nav, icon, server actions

**Files:** modify `front/src/utils/patrol-manager-routes.ts`, `front/src/utils/panel-nav.ts`, `front/src/components/system/panel-icons.tsx`, `.workbuddy-ai/tools/panel-routing.test.mjs`; create `front/src/app/actions/incident_report/admin.ts`.

**Steps:**
- [ ] Add `admin(tab?)` and `adminHistory({ reportId?, source? })` builders; add «مدیریت» nav section; add `history` icon.
- [ ] Add assertions for route values, nav presence and letters still absent.
- [ ] Implement the server actions calling the new acts.

### Task 6: Admin UI + case integration

**Files:** create `front/src/components/patrol/admin/*`, `front/src/app/patrol-manager/admin/page.tsx`, `admin/history/page.tsx`; modify `ReviewCaseEditor.tsx`, `ReportDetail.tsx`, `patrol-manager/reports/[id]/page.tsx`, `getInsuranceSources.ts`.

**Steps:**
- [ ] Build `AdminView` + five tabs + `AdminHistoryView` + `CaseAdminModal`.
- [ ] Wire case page archived state, admin button, hidden letter button, disabled editing, archived notices.
- [ ] Skip archived sources in `fetchInsuranceSources`.

### Task 7: Gates

- [ ] `cd back && deno check mod.ts`
- [ ] `cd back && deno test -A test/review-admin-policy-test.ts`
- [ ] `cd back && deno test -A test/review-admin-test.ts`
- [ ] `cd back && deno test -A test/oversight-list-test.ts`, `oversight-analysis-test.ts`, `oversight-review-bulk-test.ts`, `review-edit-policy-test.ts`, `review-edit-test.ts` (one at a time)
- [ ] `front/node_modules/.bin/tsc --noEmit`
- [ ] `npm run lint` (no new warnings)
- [ ] `python3 .workbuddy-ai/tools/review-admin-test.py`
- [ ] `python3 .workbuddy-ai/tools/panel-routing-test.py`, `review-center-test.py`, `review-analysis-test.py`, `review-map-geo-test.py`, `review-edit-test.py`, `review-letter-test.py`
- [ ] `python3 .workbuddy-ai/tools/audit-frontend-actions.py` OK
- [ ] `python3 .workbuddy-ai/tools/theme-audit.py` delta not positive
- [ ] `git diff --exit-code -- back/models` clean; declarations in sync
- [ ] Update SDD ledger and workspace memory
