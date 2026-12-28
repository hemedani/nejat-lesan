# Patrol Review Center — Phase 5: Insurance Letter Design

**Spec:** `qa_docs/patrol_dashboard/Nejat_Freeway_Patrol_Center/Nejat_Freeway_Patrol_Center_SPEC.md` chapter 17, FR-023–FR-026, TC-023–TC-026, BR-023–BR-028, VR-021–VR-025.
**Prototype:** `qa_docs/patrol_dashboard/Nejat_Freeway_Patrol_Center/Nejat_V52.html` (`editorSource` 6935, `assess` 7281, `bindLetterDatePicker` 7559, `insuranceDocx` 7977).

## Goal

Let a reviewer prepare an insurance claim letter from one eligible approved/completed report (from the case page) or several eligible reports (from an internal multi-source route), edit its damage rows with BigInt totals, pick a bank account and Jalali issue date, keep a browser-local draft, print an A4 paginated letter and download an editable Word (OOXML) file.

## Scope and constraints

- Frontend-only. No `back/models/*` changes and no new backend acts; the letter reads the saved report documents through the existing `accident.get` / `incident_report.get` server actions.
- No new npm/Deno dependencies. Jalali conversion reuses the pure helpers in `front/src/utils/review-queue.ts`; the custom calendar and the stored-ZIP OOXML writer are implemented in-repo.
- All copy is Persian RTL; error messages match the spec/prototype.
- Analysis/letter state is not global: the draft lives in `localStorage`, keyed by the combined source ids.
- Letter paper styling is intentionally fixed white/ink (a print document), not theme tokens; app chrome uses the existing theme tokens.

## Eligibility and source extraction (FR-023)

A source is eligible (`letterCanOpen(report, source)`) when:

1. `review_status` is `approved` or `completed`. (The current models have no soft-delete field, so there is no deleted check; Phase 6 owns deleted scope.)
2. Damage items are extractable:
   - **Accident with `facility_damage_dtos` array present:** at least one extractable item — description from `asset_group.name` / `damage_type` / `asset_code` and a valid positive `quantity`. An empty or item-less array does **not** fall back to legacy criteria or form answers.
   - **Form-answer damages (no `facility_damage_dtos` array):** each object in `form_answers.damages` yields a row from `damage_type`, else `damage_description`, else `damage_vehicleId`; source id `form-damage-<index>`; unit/quantity start empty.
   - **Legacy accident (no `facility_damage_dtos`, no form-answer damages):** `equipment_damages` refs (each name becomes an item), or a non-accident `incident_type` (`road_breakdown` / `road_obstacle` / `other`), or `incident_payload.needs_repair`.
   - **`incident_report`:** form-answer damages, else `equipment_damages` refs (names become items), or `needs_repair === true`.

Extracted item shape: `{ sourceId, description, unit, quantity }`. Unit/quantity may be blank on legacy items; the editor shows the incomplete-items warning and lets the reviewer complete them.

`letterSourceInfo(report, source)` builds:

| Field | Source |
| --- | --- |
| `reportNumber` | `report_id`, else `serial`, else last 6 chars of `_id` |
| `type` | accident: `type.name` or the `incident_type` label; incident report: `form_title` or «گزارش رخداد» |
| `cause` | distinct `equipment_damages` names |
| `occurredAt` | `occurred_at` else accident `date_of_accident` else `reported_at` |
| `stamp` | Tehran civil Jalali date + time: «در تاریخ YYYY/MM/DD، ساعت HH:mm» |
| `place` | `travel_direction` (unless «نامشخص») as «باند …»، `kilometer` as «کیلومتر …»، `meter` as «متر …»، `road.name` |
| `equipmentName` | distinct `asset_group.name`, else form-answer damage descriptions, else `equipment_damages` names |
| `event` | description (accident `incident_payload.description`, report `description`) with trailing punctuation stripped, plus ` (stamp)` when present |
| `evidence` | sketch reference then distinct attachment names joined «؛ » |
| `attachments` | distinct attachment names, one per line |
| `items` | extracted items |

Sketch reference is added only when `police_present === true` and at least one of `seri`/`serial` is present: «کروکی پلیس، سری …، سریال …».

**Multi-source merge** (`mergeLetterSources`): source ids are unique and sorted; a single source is used verbatim; for several sources `reportNumber` joins with « / », `type`/`cause`/`equipmentName` with «، », `place` with «؛ », `event` with «؛ » as «شماره — رویداد یا زمان», `evidence` with «؛ », `attachments` with newline deduplicated, and each item's `sourceId` becomes `${reportNumber}:${sourceId}`.

If a source stops being eligible while the editor is open, the editor redirects to `/patrol-manager/archive`; output actions re-fetch and re-check sources and stop if any is ineligible.

## Letter table (FR-024)

Columns: «ردیف، شرح خسارت یا هزینه، واحد، مقدار، مبلغ (ریال)» (+ «عملیات» in the editor). The amount input is the **total** of the row; quantity never multiplies it.

- Quantity: positive decimal (`^(\d+(\.\d+)?|\.\d+)$` with a non-zero digit); Persian/Arabic digits and «٫» normalize to ASCII.
- Amount: positive integer (`^[1-9]\d*$`); accepts Persian digits and `٬`/`,` thousands separators while typing; displayed grouped with `Intl.NumberFormat("fa-IR")`.
- Row validity: description non-empty, unit non-empty, valid quantity, valid amount. `hasText` strips zero-width/bidi marks.
- Totals use `BigInt`; `total` sums only valid rows; `totalLabel` is «جمع کل» only when the table is non-empty and every row is valid, otherwise «جمع موقت».
- Adding a row is immediate; deleting asks for confirmation; editing is inline. Changing a priced quantity (`pricedQuantity !== canonicalQuantity(quantity)`) shows «مقدار تغییر کرده است. مبلغ را بازبینی کنید.» until the amount is edited again.
- `damageSummary` starts in auto mode (`null`): displayed as the distinct from-report row descriptions joined «، » else `equipmentName`. Typing switches to manual; «بازگردانی شرح از گزارش» returns to auto mode.
- No separate policy number, vehicle specification or plate fields (GAP-12).

## Bank, identity and calendar (FR-025)

Accounts are fixed and independent of the insurer field:

| id | name | branch | iban | holder |
| --- | --- | --- | --- | --- |
| maskan (default) | بانک مسکن | سعادت‌آباد تهران | IR540140040000420220285142 | شرکت احداث، نگهداری و بهره‌برداری از آزادراه اهواز – بندر امام (ره) |
| mehr | بانک مهر ایران | سعادت‌آباد تهران | IR800600000000300375243877 | same holder |

Company identity: national id `10102356572`, economic id `411195566496`.

Calendar: Jalali date of «today» in `Asia/Tehran`, year range 1200–1600, real month length (months 1–6 = 31, 7–11 = 30, month 12 = 29/30 by leap), month/year selects, previous/next month with rollover, day selection, «امروز», close on outside pointer-down or Escape. Draft keeps the selected date and bank. Legacy drafts with an old `iban` field migrate to the matching account id (default `maskan`).

## Draft storage and output (FR-026)

- `localStorage` key `nejat.insurance-letter.v1:<sorted unique ids joined by +>`.
- Record: `{ version: 1, reportId, fields, rows, issuedLetters, savedAt }`. Invalid records are rejected with «پیش‌نویس پیشین قابل بازیابی نبود. فرم با اطلاعات گزارش باز شده است.»; storage access failure gives «دسترسی به پیش‌نویس‌های ذخیره‌شده در این مرورگر ممکن نشد.».
- Saving checks the raw stored string for a concurrent-window change; conflicts show «پیش‌نویس در پنجره دیگری تغییر کرده است. برای بازیابی آخرین ذخیره، نامه را دوباره از گزارش باز کنید.».
- Output (print/Word) finalizes the letter: if an issued snapshot with the same draft exists it is reused, otherwise the draft + letter snapshot is persisted to `issuedLetters` first; a failed persist stops output.
- Print: local B Nazanin is required. `FontFace` probes `local("B Nazanin")` etc.; when missing the preview falls back to the fallback font with a notice and printing is refused with the spec message. Word export is not blocked by a missing font.
- Print pagination measures A4 sheets (210mm × 296.9mm) in a hidden meter, repeats the letterhead/footer and table header on every sheet, keeps the signature with the final row group, then prints via a new window with `@page { size: A4; margin: 0 }`.
- Word: editable OOXML (`word/document.xml`, `styles.xml`, `header1.xml`, `footer1.xml`, embedded letterhead/footer PNGs) with `B Nazanin` run fonts, RTL paragraphs, table with repeating header row and merged total row; packaged as a stored (uncompressed) ZIP in `Nejat_Insurance_<safeNumber>.docx` where `safeNumber = reportNumber.replace(/[^\w-]/g, "_")`.
- `issuedLetters` is kept in the record but has no archive-version UI.

## Routes and UI

- `patrolManagerRoutes.letters()` → `/patrol-manager/letters` (multi-source index, linked from the patrol-manager sidebar under «بررسی»).
- `patrolManagerRoutes.insuranceLetter(ids, from?)` → `/patrol-manager/letters/<sorted unique ids joined by +>` plus `?from=letters` when opened from the index.
- `/patrol-manager/letters/page.tsx` lists eligible sources (checkbox, type, status, occurrence date) and opens the editor; empty state «گزارش تأییدشده دارای خسارت در دسترس نیست.»; no selection shows «دست‌کم یک گزارش تأییدشده دارای خسارت انتخاب کنید.».
- `/patrol-manager/letters/[ids]/page.tsx` hosts the editor: header/back, summary, field groups, live preview, editable table, validation banner, draft status, save/print/Word.
- Eligible case pages show a «تهیه نامه بیمه» button linking to the single-source editor and a «اقلام خسارت ثبت‌شده» source section.

## Files

| File | Responsibility |
| --- | --- |
| `front/src/utils/review-letter.ts` | Pure eligibility, source merge, draft storage, table rules, calendar, model, markup, OOXML files, stored ZIP |
| `front/src/utils/letter-print.ts` | Browser-only A4 pagination and print-window rendering |
| `front/src/utils/letter-style.ts` | Scoped letter/editor CSS (paper + print) |
| `front/src/app/actions/incident_report/getInsuranceSources.ts` | Server actions fetching sources and eligible source summaries |
| `front/src/components/patrol/letters/InsuranceLetterView.tsx` | Letter editor host |
| `front/src/components/patrol/letters/LetterCalendar.tsx` | Jalali date picker |
| `front/src/components/patrol/letters/LettersIndexView.tsx` | Multi-source selection route |
| `front/src/components/patrol/letters/LetterSourceSection.tsx` | Case-page damage items block |
| `front/src/app/patrol-manager/letters/page.tsx`, `letters/[ids]/page.tsx` | Route hosts |
| `front/src/utils/patrol-manager-routes.ts` | `letters()`, `insuranceLetter()` |
| `front/src/components/patrol/editor/ReviewCaseEditor.tsx`, `front/src/components/patrol/ReportDetail.tsx` | «تهیه نامه بیمه» button + source section |
| `front/public/letters/letterhead.png`, `footer.png` | Extracted letterhead/footer artwork |
| `.workbuddy-ai/tools/review-letter-test.py`, `review-letter.test.mjs` | Pure-module assertions |

## Known limitations (carried from the prototype/spec)

- No official holiday/calendar feed; the calendar is algorithmic.
- The current models have no soft-deleted flag, so deleted reports are not filtered here.
- Sketch availability is inferred from `police_present` plus `seri`/`serial`; the models have no explicit `sketch.status`.
- `facility_damage_dtos` has no per-line component id; row source ids are `damage-<index>`, while form-answer rows use `form-damage-<index>`.
- Font files are not redistributed; printing requires a locally installed B Nazanin.
- The multi-source index reads up to 100 approved/completed reports and checks eligibility per report.
