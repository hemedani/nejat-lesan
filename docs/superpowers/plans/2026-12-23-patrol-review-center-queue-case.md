# Patrol Review Center — Phase 1: Queue, Archive and Source-Aware Case Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the patrol manager a real review center: a queue and archive backed by the existing oversight acts, queue sorting/counts that match the spec, and a case page that opens the right collection and starts a submitted report's review once.

**Architecture:** Reuse `incident_report.getOversightList` and `getReportDetail` instead of adding new acts or changing models. Extend the oversight list additively with `occurred_at`/`reported_at`, an optional `sort: "queue"` and a `statusCounts` facet, then build the `/patrol-manager` queue and archive pages from a pure view-model module and three client components. Replace the hardcoded `source="accident"` case page with a `?source=`-aware page that reuses `ReportDetail` and `ReviewActions`.

**Tech Stack:** Deno + Lesan + MongoDB aggregation, Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, existing `.workbuddy-ai/tools/` compile-and-assert frontend tests.

**Spec:** `qa_docs/patrol_dashboard/Nejat_Freeway_Patrol_Center/Nejat_Freeway_Patrol_Center_SPEC.md` (chapters 2, 3, 5, 6, 7, 9, 11–16, 19, 20, 21, 27) and its reference prototype `qa_docs/patrol_dashboard/Nejat_Freeway_Patrol_Center/Nejat_V52.html`.

## Global Constraints

- All user-facing copy is Persian and RTL; option order, status labels and error copy come from the spec/existing `patrol-status.ts` maps.
- **Never change backend data models** (`back/models/*`). This phase changes only backend acts/pipelines and frontend code.
- Do not add npm/Deno dependencies.
- Backend formatting: tabs, 4-space width, 80 columns (`back/deno.json`). Frontend: 2-space indent.
- User-facing backend errors are Persian; frontend uses `getPatrolErrorMessage` / `unwrapApiResponse`.
- Do not log tokens, request bodies, personnel data or file contents.
- Route builders only: never build `/patrol-manager/...` URLs in components; use `patrolManagerRoutes` and `reportDetailHref`.
- Keep existing org/unit oversight console behavior compatible: default list sort stays newest-first, existing filters and response fields stay intact.
- After backend act changes, regenerate `back/declarations/selectInp.ts` (server boot with type generation), copy it to `front/src/types/declarations/selectInp.ts`, and run `python3 .workbuddy-ai/tools/audit-frontend-actions.py` (must print `OK`).
- Do not commit unless the user explicitly asks after implementation.

## Roadmap and Spec Coverage

The QA spec spans several independent subsystems. This document is the Phase 1 plan; each later phase gets its own plan before implementation.

| Phase / plan | Spec IDs | Scope |
| --- | --- | --- |
| **Phase 1 — this plan** | FR-001 (partial), FR-002 (partial), FR-003, FR-004 (partial), FR-015 (auto-start/return), FR-017 (existing approve), FR-018 (existing complete) | Review-center shell/nav, queue + archive lists, server-backed queue sort/counts, source-aware case page, once-only auto-start of review, notices |
| Phase 2 — `patrol-review-case-editing` | FR-007 (location edit), FR-008, FR-009, FR-010, FR-011, FR-012, FR-013, FR-014, FR-016, FR-018 (sketch gate), FR-022 | Editable case fields, plate/vehicle/person/damage cards, files, compare, reject, complete with sketch series/serial, print/JSON |
| Phase 3 — `patrol-review-map` | FR-005, FR-006, FR-007 | Queue/archive table + map sync, geometry filter, layer settings/errors, location picker |
| Phase 4 — `patrol-review-analysis` | FR-021, FR-027–FR-034 | Eight analysis tabs, shared filter model, period generation, CSV export |
| Phase 5 — `patrol-review-insurance-letter` | FR-023–FR-026 | Single- and multi-source letter editor, BigInt rows, bank/calendar, draft storage, print/Word export |
| Phase 6 — `patrol-review-admin` | FR-019, FR-020 | Superadmin restore/numbering/deleted scope, admin tabs, history/audit/CSV |

Known Phase 1 limitations that will be carried into the later plans (not silently invented):

- Backend `review_status` has no `rejected` value and the transition table has no review-reject action. Archive shows `approved` and `completed`; sync rejections are shown as a notice on the case, not as a review-archive status.
- Backend `getOrgReportBase` gives Manager/Ghost every patrol report; per-reviewer assignment is not represented in the models. The queue/archive use the existing scope unchanged.
- Filters limited by the existing oversight act (number/search, report type, occurrence date range, status) ship in Phase 1; collision/severity/direction/submission-date/geometry filters wait for the map/filter phase.

## Review Focus

These are the inputs/conditions most likely to be wrong even when the happy path works; each gets a test in the owning task.

1. **Legacy `review_status` missing/null:** a queued report with no `review_status` must appear as submitted in the queue and in submitted status counts; selecting `under_review` must not include it.
2. **Queue sorting and paging:** waiting rows (`submitted`, `under_review`, `returned`) sort by oldest `reported_at` first, every other status by newest `reported_at` first, with a deterministic `_id` tiebreaker so pages never overlap or skip.
3. **Status counts:** card counts ignore the selected status, still honor search/type/date/organization filters, include legacy missing status as `submitted`, and agree with `total` when the "all" card is active.
4. **Case source and auto-start:** a row opened with `?source=incident_report` must query `incident_report`; auto-start runs once per case load and a refused auto-start must leave the case readable.
5. **URL state:** reload/back/forward preserves status, filters and page; an unknown or wrong-mode `status` in the URL falls back to the mode default; returning from a case keeps the queue page.

---

## File Structure

**Frontend — new (Task 1, pure)**

| File | Responsibility |
| --- | --- |
| `front/src/utils/patrol-manager-routes.ts` | Pure route builders: `root()`, `queue()`, `archive()`. |
| `front/src/utils/review-queue.ts` | Pure queue/archive mode constants, URL parsing/serialization and `toOversightFilters`. |
| `front/src/utils/review-case.ts` | Pure `shouldAutoStartReview(report)` and `caseNotice(report)`. |

**Frontend — new (Task 3, UI)**

| File | Responsibility |
| --- | --- |
| `front/src/components/patrol/ReviewCenterView.tsx` | Client host: URL filter state, data load, status counts, paging, error/empty/loading. |
| `front/src/components/patrol/ReviewQueueFilters.tsx` | Status cards, search, report type, occurrence date range and reset. |
| `front/src/components/patrol/ReviewQueueTable.tsx` | Table/cards with report number, type, occurrence, submission, officer and review status; links through `reportDetailHref`. |
| `front/src/app/patrol-manager/page.tsx` | Queue route host. |
| `front/src/app/patrol-manager/archive/page.tsx` | Archive route host. |

**Frontend — modified**

| File | Change |
| --- | --- |
| `front/src/utils/panels.ts` | `patrol-manager` panel path becomes `/patrol-manager`. |
| `front/src/utils/panel-nav.ts` | `PATROL_MANAGER_NAV`: `خانه` → `/patrol-manager`, `بایگانی` → `/patrol-manager/archive`; keep `اطلاع‌ها`. |
| `front/src/app/patrol-manager/dashboard/page.tsx` | Redirect to `/patrol-manager`. |
| `front/src/app/patrol-manager/reports/page.tsx` | Redirect to `/patrol-manager`. |
| `front/src/app/patrol-manager/reports/[id]/page.tsx` | Replace hardcoded accident source page with source-aware case page + auto-start + back link. |
| `front/src/components/template/AdminDashboard.tsx`, `front/src/components/organisms/NewFooter.tsx` | Link to `/patrol-manager` via builder/route constant instead of hand-built URL. |
| `front/src/services/report-sources.ts` | Add row timestamps, `sort`, `statusCounts` result type. |
| `front/src/app/actions/incident_report/getOversightList.ts` | Pass `sort`; return `statusCounts`. |
| `front/src/app/actions/incident_report/getReportDetail.ts` | Project `updatedAt` on both models. |
| `front/src/types/report-detail.ts` | Add `updatedAt?: string`. |
| `front/src/components/patrol/ReportDetail.tsx` | Show last-edit metadata and rejection notice from `caseNotice`. |

**Backend — modified (Task 2; no model changes)**

| File | Change |
| --- | --- |
| `back/src/incident_report/oversight/pipeline.ts` | Add normalized `occurred_at`/`reported_at` shape + projection, queue sort, `statusCountsPipeline`, missing-status handling. |
| `back/src/incident_report/oversight/getOversightList/getOversightList.val.ts` | Accept optional `sort: "newest" | "queue"`. |
| `back/src/incident_report/oversight/getOversightList/getOversightList.fn.ts` | Run status-count pipeline, return `statusCounts`. |

**Tests/tools**

| File | Responsibility |
| --- | --- |
| `back/test/oversight-list-test.ts` | Pipeline/act assertions for timestamps, queue sort, missing status, status counts. |
| `.workbuddy-ai/tools/review-center-test.py` + `.test.mjs` | Compile and assert `review-queue.ts` and `review-case.ts`. |
| `.workbuddy-ai/tools/panel-routing-test.py` + `.test.mjs` | Compile `patrol-manager-routes.ts`, assert route values, nav root/archive, banned hand-built `/patrol-manager` URLs. |
| `front/src/types/declarations/selectInp.ts` | Regenerated from backend; must contain `sort?: "newest" | "queue"` for `getOversightList`. |

---

### Task 1: Pure review-center routes and view-model helpers

**Files:**
- Create: `front/src/utils/patrol-manager-routes.ts`
- Create: `front/src/utils/review-queue.ts`
- Create: `front/src/utils/review-case.ts`
- Create: `.workbuddy-ai/tools/review-center-test.py`, `.workbuddy-ai/tools/review-center.test.mjs`
- Modify: `.workbuddy-ai/tools/panel-routing-test.py`, `.workbuddy-ai/tools/panel-routing.test.mjs`

**Interfaces:**
- Consumes: `ReportSource` from `front/src/types/report-detail.ts`; `ReviewStatus`, `SyncStatus` from `front/src/types/patrol.ts`; `OversightFilters` from `front/src/services/report-sources.ts`; `reportDetailHref` from `front/src/utils/report-routes.ts`.
- Produces:
  - `patrolManagerRoutes: { root(): string; queue(): string; archive(): string }` with values `/patrol-manager`, `/patrol-manager`, `/patrol-manager/archive`.
  - `type ReviewCenterMode = "queue" | "archive"`.
  - `type ReviewCenterFilters = { status?: ReviewStatus; search?: string; dateFrom?: string; dateTo?: string; groupKeys?: string[]; page: number }`.
  - `REVIEW_QUEUE_STATUSES: ReviewStatus[] = ["submitted", "under_review", "returned"]`.
  - `REVIEW_ARCHIVE_STATUSES: ReviewStatus[] = ["approved", "completed"]`.
  - `REVIEW_CENTER_PAGE_SIZE = 10`.
  - `parseReviewCenterSearch(raw: string | URLSearchParams, mode: ReviewCenterMode): ReviewCenterFilters`.
  - `toReviewCenterQuery(filters: ReviewCenterFilters): string` (returns query without leading `?`, omits defaults and empty values; includes `page` only when > 1).
  - `toOversightFilters(filters: ReviewCenterFilters, mode: ReviewCenterMode, organizationId?: string): OversightFilters` (sets `limit: 10`, `sort: "queue"`, mode default or selected `reviewStatus`).
  - `shouldAutoStartReview(report: Pick<ReportDetailDoc, "review_status" | "sync_status">): boolean`.
  - `caseNotice(report: Pick<ReportDetailDoc, "review_status" | "review_reason" | "sync_status" | "rejection_reason">): { tone: "amber" | "rose"; message: string } | null`.

- [ ] **Step 1: Write the pure helper tests**

In `.workbuddy-ai/tools/review-center.test.mjs`, import from `./review-queue.js` and `./review-case.js`. Assert:
- queue default and archive default filters;
- `status=under_review` round-trips in queue; `status=approved` in archive;
- `status=approved` in queue and `status=submitted` in archive are ignored and fall back to mode defaults;
- page parses to `1` for invalid/zero/negative/fractional values, valid page preserved;
- empty/whitespace search, empty groupKeys, invalid status all omitted;
- query serialization round-trips page/search/type/date/status and omits `page=1` and empty values;
- `toOversightFilters` always sets `limit: 10`, `sort: "queue"`, includes `organizationId` only when provided, and combines selected status with mode defaults;
- `shouldAutoStartReview` is true only for `submitted` with `sync_status` `synced` or `queued` (including missing `review_status` treated as submitted), false for returned/approved/completed/rejected/draft/syncing/rejected;
- `caseNotice` returns an amber notice for returned with reason, a rose notice for `sync_status: "rejected"` with reason, and null when the required reason is absent.

In `.workbuddy-ai/tools/panel-routing.test.mjs`, add assertions that `patrolManagerRoutes.root()` is `/patrol-manager`, `queue()` is `/patrol-manager`, `archive()` is `/patrol-manager/archive`, and `reportDetailHref(patrolManagerRoutes.root(), "abc123", "incident_report")` is `/patrol-manager/reports/abc123?source=incident_report`.

- [ ] **Step 2: Run the helper tests to see them fail**

Run: `python3 .workbuddy-ai/tools/review-center-test.py`
Expected: FAIL because `review-queue.js` / `review-case.js` do not exist yet (or assertions fail).

- [ ] **Step 3: Implement the three pure modules**

`patrol-manager-routes.ts` exports only the route builder object (pure, no imports). `review-queue.ts` uses only `import type` for shared types; implement the functions above with no React/Next imports. `review-case.ts` uses only `import type { ReportDetailDoc }`. Keep all option arrays frozen/typed so exhaustiveness is visible.

Update `.workbuddy-ai/tools/panel-routing-test.py` to compile `src/utils/patrol-manager-routes.ts` and import it in `panel-routing.test.mjs`. Update `.workbuddy-ai/tools/review-center-test.py` to compile `src/utils/review-queue.ts` and `src/utils/review-case.ts` into the temp dir and run `review-center.test.mjs` (same strip/rename pattern as `reports-csv-test.py`).

- [ ] **Step 4: Run both helper test scripts**

Run:
- `python3 .workbuddy-ai/tools/review-center-test.py`
- `python3 .workbuddy-ai/tools/panel-routing-test.py`
Expected: all assertions pass.

- [ ] **Step 5: Run frontend type-check**

Run: `cd front && npx tsc --noEmit -p tsconfig.json`
Expected: pass (no callers changed yet).

---

### Task 2: Backend queue sort, row timestamps and status counts

**Files:**
- Modify: `back/src/incident_report/oversight/pipeline.ts`
- Modify: `back/src/incident_report/oversight/getOversightList/getOversightList.val.ts`
- Modify: `back/src/incident_report/oversight/getOversightList/getOversightList.fn.ts`
- Modify: `front/src/services/report-sources.ts`
- Modify: `front/src/app/actions/incident_report/getOversightList.ts`
- Test: `back/test/oversight-list-test.ts`
- Regenerate: `back/declarations/selectInp.ts`, `front/src/types/declarations/selectInp.ts`

**Interfaces:**
- Produces:
  - `export type OversightSort = "newest" | "queue"`; `OversightFilters` gains optional `sort?: OversightSort`.
  - `OversightRow` gains `occurred_at?: string` and `reported_at?: string`.
  - `export type OversightListResult = { rows: OversightRow[]; total: number; statusCounts: Record<string, number> }`.
  - `getOversightList` response gains `statusCounts`; `fetchOversightList` returns `OversightListResult`.
  - `export const statusCountsPipeline = (scope: Document, filters: OversightRowFilters): Document[]`.
- Consumes: existing `resolveOversightScope`, `oversightMatchStages`, `sharedMatch`, `ROW_PROJECTION`, `buildOversightPipeline`.

- [ ] **Step 1: Write the failing backend pipeline tests**

Extend `back/test/oversight-list-test.ts` with tests that inspect the built pipeline objects:
- `buildOversightPipeline({ scope, filters: { ...NO_FILTERS, sort: "queue" } })` contains a queue-order computation using `$ifNull` review status (missing → `submitted`) and a `$sort` with `queue_order: 1, _id: -1`; the waiting set is exactly `["submitted","under_review","returned"]`.
- Default pipeline (`sort` absent) keeps `$sort: { sort_at: -1, _id: -1 }`.
- `ROW_PROJECTION` (or the rows facet projection stage) includes `occurred_at: 1` and `reported_at: 1`; `REPORT_SHAPE` / `ACCIDENT_SHAPE` normalize both fields (accident occurrence from `date_of_accident`; report occurrence from `occurred_at`; both submissions from `reported_at` fallback to `createdAt`).
- `reviewStatus: ["submitted"]` produces an `$or` that matches missing/null `review_status` in addition to `submitted`; `reviewStatus: ["returned"]` stays a plain `review_status: { $in: [...] }` check.
- `statusCountsPipeline(scope, filters)` applies the same match as the list but with `reviewStatus` removed from the filter object, then groups by `$ifNull` `review_status` → `submitted`.

Run: `cd back && deno test -A test/oversight-list-test.ts`
Expected: FAIL on the new assertions.

- [ ] **Step 2: Implement the pipeline extensions**

In `pipeline.ts`:
- Add `OversightSort`, `sort` on `OversightFilters`, timestamps in both shapes and `ROW_PROJECTION`, and the `statusCountsPipeline` export.
- Add missing/null handling for `"submitted"` in `sharedMatch`'s existing `orGroups` collection; keep the `["returned"]` branch shape unchanged so existing tests still pass.
- In `buildOversightPipeline`, use the existing newest sort when `sort` is absent/`"newest"`; for `"queue"` add `queue_order` before sorting: waiting statuses get `+submitted_epoch` (ascending = oldest first), non-waiting get `-submitted_epoch` (ascending = newest first), with `_id: -1` as tiebreaker. Use `$ifNull` of `reported_at` then `createdAt` for the epoch and `$toLong` for conversion.
- In `getOversightList.val.ts`, import `enums` and add `sort: optional(enums(["newest", "queue"]))` to the `set` object (only the list act, not the shared filter struct used by stats).
- In `getOversightList.fn.ts`, build a typed `filters` object, pass `sort`, run `statusCountsPipeline` and the list pipeline in parallel with `Promise.all`, map grouped rows to `statusCounts` (default missing ids to `"submitted"`), and return `{ rows, total, statusCounts }`.

- [ ] **Step 3: Update frontend shared types and server action**

In `report-sources.ts`, add `occurred_at`/`reported_at` to `OversightRow`, `sort?: "newest" | "queue"` to `OversightFilters`, and export `OversightListResult`. In `getOversightList.ts`, add `sort: filters.sort` to the typed `set`, return `{ rows, total, statusCounts }` with `statusCounts: body?.statusCounts ?? {}`. Keep `OrgReportsView` compatible by returning the same `rows`/`total` keys.

- [ ] **Step 4: Regenerate declarations and audit actions**

Start the backend once with type generation enabled per `back/docs/07-patrol-dashboard-frontend-ai-agent-guide.md` (run `deno run -A ./mod.ts` in `back/`, stop after `back/declarations/selectInp.ts` is written), then:
- `cp back/declarations/selectInp.ts front/src/types/declarations/selectInp.ts`
- Verify the declaration's `getOversightList.set` includes `sort?: ("newest" | "queue")`.
- Run `python3 .workbuddy-ai/tools/audit-frontend-actions.py`; expected `OK`.

- [ ] **Step 5: Run backend checks and tests**

Run:
- `cd back && deno check mod.ts`
- `cd back && deno test -A test/oversight-list-test.ts`
Expected: pass.

---

### Task 3: Queue and archive UI, review-center navigation and routes

**Files:**
- Create: `front/src/components/patrol/ReviewCenterView.tsx`
- Create: `front/src/components/patrol/ReviewQueueFilters.tsx`
- Create: `front/src/components/patrol/ReviewQueueTable.tsx`
- Create: `front/src/app/patrol-manager/page.tsx`
- Create: `front/src/app/patrol-manager/archive/page.tsx`
- Modify: `front/src/app/patrol-manager/dashboard/page.tsx` (redirect `/patrol-manager`)
- Modify: `front/src/app/patrol-manager/reports/page.tsx` (redirect `/patrol-manager`)
- Modify: `front/src/utils/panels.ts`, `front/src/utils/panel-nav.ts`
- Modify: `front/src/components/template/AdminDashboard.tsx`, `front/src/components/organisms/NewFooter.tsx`
- Modify: `.workbuddy-ai/tools/panel-routing-test.py`, `.workbuddy-ai/tools/panel-routing.test.mjs`

**Interfaces:**
- Consumes: `patrolManagerRoutes`, `ReviewCenterMode`, `parseReviewCenterSearch`, `toReviewCenterQuery`, `toOversightFilters`, `REVIEW_CENTER_PAGE_SIZE`, `REVIEW_QUEUE_STATUSES`, `REVIEW_ARCHIVE_STATUSES` from Task 1; `fetchOversightList` returning `OversightListResult` from Task 2; `fetchOversightStats` is not used in Phase 1; `loadOrgFormDefinitions`; `usePanelScope`; `formatDate`, `fullName` from `ReportList`; `StatusBadge`; `reviewStatusMeta`.
- Produces:
  - `ReviewCenterView({ mode }: { mode: ReviewCenterMode })`.
  - `ReviewQueueFilters({ mode, value, counts, forms, loading, onChange, onReset }: ...)`.
  - `ReviewQueueTable({ rows }: { rows: OversightRow[] })`.

- [ ] **Step 1: Extend the routing assertions**

In `panel-routing.test.mjs`, assert:
- `PANEL_NAV["patrol-manager"]` for a Manager contains `/patrol-manager` (home) and `/patrol-manager/archive`, and does not contain `/forms`;
- the patrol-manager nav root equals `getPanelById("patrol-manager").path`.

In `panel-routing-test.py`, add `/patrol-manager` hand-built URL patterns to the R6 banned list for `src/components` (`href="/patrol-manager`, `push("/patrol-manager`, `replace("/patrol-manager`), and add an assertion that `ReviewQueueTable.tsx` uses `reportDetailHref(` (not an inline `/reports/${` template).

Run: `python3 .workbuddy-ai/tools/panel-routing-test.py`
Expected: FAIL after nav/route edits are pending; keep this test as the gate for Step 2–4.

- [ ] **Step 2: Build the three client components**

`ReviewCenterView`:
- reads `useSearchParams`, calls `parseReviewCenterSearch(searchParams.toString(), mode)`; keeps URL as the single source of truth via `router.replace(`${pathname}?${toReviewCenterQuery(next)}`, { scroll: false })`;
- uses `usePanelScope()` to read the optional `orgId`; passes it to `toOversightFilters(filters, mode, orgId)`;
- calls `fetchOversightList` on filter/page/mode/org change; tracks `rows`, `total`, `statusCounts`, `loading`, `error`;
- loads `forms` through `loadOrgFormDefinitions(orgId)` only when `orgId` is present; on failure leaves the type filter with only the explicit «تصادف» option;
- renders heading (`صف بررسی گزارش‌ها` / `بایگانی گزارش‌ها`), `ReviewQueueFilters`, then error/loading/empty (`گزارشی با این فیلتر یافت نشد.`) or table plus prev/next paging (`صفحه X از Y · N گزارش`, disabled at bounds). `totalPages` uses the response `total` and page size 10.
- On filter change resets `page` to 1; on status card change resets `page` to 1; keeps other filters.

`ReviewQueueFilters`:
- status cards are single-select: `همه` (no `status`) plus the mode's statuses, each showing the count from `counts` (`همه` = sum of the mode's status counts; missing keys are 0 formatted with `toLocaleString("fa-IR")`); active card is visually selected and has `aria-pressed`;
- search form submits trimmed text (`search`); report type pills (`همه` + `تصادف` + org form titles when loaded); occurrence date inputs `dateFrom`/`dateTo`; reset button clears all filters (`{ page: 1 }`);
- search input draft syncs from `value.search` when URL changes elsewhere, matching `OversightFilterBar` behavior.

`ReviewQueueTable`:
- columns exactly: `گزارش`, `نوع گزارش`, `زمان وقوع`, `زمان ارسال`, `مأمور گشت`, `وضعیت بررسی`;
- report label uses `report_id || #serial || #last6`; the label and a `مشاهده` link both use `reportDetailHref(patrolManagerRoutes.root(), row._id, row.source)`;
- type includes `group_title` (fallback `تصادف` for `source === "accident"`, otherwise `فرم`) and `FormIcon` if available, plus severity badge when present;
- occurrence uses `row.occurred_at ?? row.sort_at`; submission uses `row.reported_at`; missing dates render `—`;
- officer shows `fullName(row.officer)`, personnel code (LTR) and patrol unit; status uses `StatusBadge kind="review"`;
- mobile card stack mirrors the desktop columns; all links are keyboard-focusable.

- [ ] **Step 3: Add routes and redirects, update navigation and links**

- Create `front/src/app/patrol-manager/page.tsx` and `.../archive/page.tsx` as thin `"use client"` pages rendering `<Suspense fallback={...}><ReviewCenterView mode="..."/></Suspense>`; the layout already supplies `PanelGuard`, `PanelScopeProvider` and `PanelShell`.
- Replace `dashboard/page.tsx` and `reports/page.tsx` with server redirects to `/patrol-manager` (`import { redirect } from "next/navigation"`; export default redirects) so old bookmarks still land on the queue.
- In `panels.ts`, change the patrol-manager `path` to `/patrol-manager`. In `panel-nav.ts`, update `PATROL_MANAGER_NAV` to `خانه` → `/patrol-manager`, `بایگانی` → `/patrol-manager/archive`, keep the announcements section unchanged.
- Replace the hand-built `/patrol-manager/dashboard` links in `AdminDashboard.tsx` and `NewFooter.tsx` with `/patrol-manager` (or `patrolManagerRoutes.root()` if the component is client-safe; import only the pure builder).

- [ ] **Step 4: Run routing, helper and type checks**

Run:
- `python3 .workbuddy-ai/tools/panel-routing-test.py`
- `python3 .workbuddy-ai/tools/review-center-test.py`
- `cd front && npx tsc --noEmit -p tsconfig.json`
Expected: pass. Then run a manual smoke if the dev stack is available: queue loads rows, status card counts stay fixed when a card is selected, search/type/date filters update the URL, paging keeps order, archive loads only approved/completed.

---

### Task 4: Source-aware case page with once-only auto-start and notices

**Files:**
- Modify: `front/src/app/patrol-manager/reports/[id]/page.tsx`
- Modify: `front/src/app/actions/incident_report/getReportDetail.ts`
- Modify: `front/src/types/report-detail.ts`
- Modify: `front/src/components/patrol/ReportDetail.tsx`
- Test: `.workbuddy-ai/tools/review-center.test.mjs` (already covers `shouldAutoStartReview` / `caseNotice` in Task 1)

**Interfaces:**
- Consumes: `parseReportSource`, `reportDetailHref`, `patrolManagerRoutes`, `fetchReportDetail`, `reviewReport`, `reviewIncidentReport`, `reviewProjection`, `shouldAutoStartReview`, `caseNotice`, `ReportDetail`.
- Produces: case page reading `source` from `?source=`; `ReportDetailDoc.updatedAt`.

- [ ] **Step 1: Add projection and type support**

Add `updatedAt: 1` to both `ACCIDENT_PROJECTION` and `INCIDENT_REPORT_PROJECTION` in `getReportDetail.ts`, and `updatedAt?: string` to `ReportDetailDoc` in `report-detail.ts`.

- [ ] **Step 2: Add case header metadata and notices**

In `ReportDetail.tsx`:
- extend the header meta line with the last edit when present: `آخرین ویرایش: <formatJalaliDateTime(report.updatedAt)>`;
- render `caseNotice(report)` (from `review-case.ts`) as a full-width banner above the content grid when non-null (amber for returned reasons, rose for sync rejection), without changing the existing returned-reason block in `ReportSummaryCard`.

- [ ] **Step 3: Rewrite the case page**

Replace the Manager/Ghost-only accident detail page with:
- `const source = parseReportSource(searchParams?.get("source"));`
- a shared `load` that calls `fetchReportDetail(id, source)` and sets the report;
- an `autoStartedRef` keyed by `${id}:${source}`: after a successful fetch, if `allowed && shouldAutoStartReview(doc)`, call the matching server action (`reviewReport` for accident, `reviewIncidentReport` for incident_report) with `{ reportId: doc._id, action: "start_review" }` and the existing review projection shape, then reload once. Wrap in try/catch and ignore refusals so a refused auto-start leaves the report visible; never retry the same case in the same mount;
- a back link to `patrolManagerRoutes.queue()` with copy `→ بازگشت به صف بررسی`;
- render `<ReportDetail report={report} source={source} manager organizationId={report.organization?._id} onRefresh={load} />`.

Keep the `RoleNotice` for non-Manager/Ghost levels and the error/retry states. Do not add a second fetch for review history; it remains embedded in `fetchReportDetail`.

- [ ] **Step 4: Verify the case flow**

Run:
- `python3 .workbuddy-ai/tools/review-center-test.py`
- `cd front && npx tsc --noEmit -p tsconfig.json`
Manual check when dev stack is available: open a queue row of each source (accident and an `incident_report` form row), verify the correct record loads, a submitted row becomes `در حال بررسی` exactly once after opening, a returned/rejected row shows its notice, and the back link returns to the queue.

---

### Task 5: Final verification, traceability and open issues

**Files:**
- Read/verify: all files above; no new docs unless needed.

- [ ] **Step 1: Run the full relevant automated checks**

Run:
- `cd back && deno check mod.ts`
- `cd back && deno test -A test/oversight-list-test.ts`
- `cd back && deno test -A test/oversight-review-bulk-test.ts` (reviewTransition unchanged, regression check)
- `python3 .workbuddy-ai/tools/audit-frontend-actions.py`
- `python3 .workbuddy-ai/tools/panel-routing-test.py`
- `python3 .workbuddy-ai/tools/review-center-test.py`
- `cd front && npx tsc --noEmit -p tsconfig.json && npx next lint`
Expected: all green. Fix failures rather than skipping; backend tests that share DB run one file at a time.

- [ ] **Step 2: Verify model and scope constraints**

Run `git diff -- back/models` and confirm it is empty. Confirm `git diff --stat` contains no new dependencies and no commits.

- [ ] **Step 3: Report traceability**

In the completion report, map Phase 1 to FR-001/002/003/004/015/017/018 and list the known limitations from the Roadmap section (no review-rejected status, no reviewer assignment, phase-deferred filters/editing/map/analysis/letter/admin). Do not claim later-phase requirements are implemented.

---

## Open Issues and Deliberate Simplifications

- **OI-01 review rejection status:** `review_status` enum has no `rejected`; archive cards show `approved`/`completed`, while sync `rejected` is a notice. Adding review-reject needs a model decision, which this plan forbids.
- **OI-02 reviewer assignment:** spec queue assignment is not represented in the models; Manager/Ghost continue to see all patrol reports per `getOrgReportBase`.
- **OI-03 reviewer snapshot on transition:** existing `applyReviewTransition` writes the reviewer only in `review_history`, not the top-level `reviewer` snapshot; left unchanged in Phase 1.
- **OI-04 filters:** collision/severity/direction/submission-date/geometry filters and sortable column headers are deferred; server-side filter support for those fields is not added in this phase.
- **OI-05 archive rejected map behavior:** rejected rows never appear on the map; map arrives in Phase 3.
- **OI-06 auto-start refusal:** if the backend refuses `start_review` (unsynced or changed status), the case stays readable and the reviewer can still act via `ReviewActions` where available.
- **OI-07 page size:** spec default is 10; existing org oversight console keeps its own 25-row page size untouched.
