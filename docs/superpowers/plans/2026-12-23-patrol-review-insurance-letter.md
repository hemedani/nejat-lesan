# Patrol Review Center — Phase 5: Insurance Letter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement FR-023–FR-026: an insurance-letter editor opened from an eligible case page or an internal multi-source route, with BigInt damage rows, bank accounts and a Jalali calendar, browser-local drafts, A4 print pagination and editable Word (OOXML) export.

**Architecture:** A pure module (`front/src/utils/review-letter.ts`) owns eligibility, source extraction/merge, draft storage validation/migration, table rules, the calendar math, the letter model, HTML markup, OOXML files and the stored ZIP writer. A browser-only helper (`letter-print.ts`) paginates measured A4 sheets. Server actions fetch the source reports through the existing `getReportDetail`/`getOversightList` server functions. Client components host the multi-source index and the editor; the case page gains a «تهیه نامه بیمه» button and a damage-items section.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, existing `.workbuddy-ai/tools/` compile-and-assert frontend tests.

**Spec:** `docs/superpowers/specs/2026-12-23-patrol-review-insurance-letter-design.md`; QA spec chapter 17, FR-023–FR-026, TC-023–TC-026; prototype `Nejat_V52.html` (`editorSource` 6935, `assess` 7281, `bindLetterDatePicker` 7559, `insuranceDocx` 7977).

## Global Constraints

- Frontend only: never change `back/models/*`, never add a backend act, never add npm/Deno dependencies.
- All user-facing copy is Persian RTL; error/notice copy follows the spec/prototype.
- Frontend 2-space indent; TypeScript strict.
- Route builders only: never hand-build `/patrol-manager/...` URLs in components; use `patrolManagerRoutes`.
- No hardcoded Tailwind colour utilities in new components; use theme tokens (`bg-surface`, `text-fg`, `border-line`, `tint-*`, `brand`). The letter paper/print CSS is a fixed white/ink document, declared in `letter-style.ts`.
- Letter drafts live in `localStorage` keyed by `nejat.insurance-letter.v1:<sorted unique ids joined by +>`; no server persistence.
- The internal `letters` route is not linked from the sidebar.
- Do not commit unless the user explicitly asks after implementation.

## Roadmap

| Phase | Spec IDs | Status |
| --- | --- | --- |
| Phase 1–4 | FR-001–FR-018, FR-021, FR-022, FR-027–FR-034 | Complete |
| **Phase 5 — this plan** | FR-023–FR-026 | In progress |
| Phase 6 — `patrol-review-admin` | FR-019, FR-020 | Pending |

## Review Focus

1. **Eligibility boundaries:** an accident with an empty `facility_damage_dtos` array must not fall through to legacy `equipment_damages`; an approved/completed report without extractable items must not open; a source that becomes ineligible must stop output and return to the archive.
2. **BigInt and row validity:** totals sum only valid rows; an invalid row keeps the label «جمع موقت»; changing a priced quantity raises the review warning; amount is the row total and never multiplied by quantity.
3. **Draft round-trip:** invalid records are rejected with the spec notice; legacy `iban` migrates to the matching account id; concurrent-window conflicts refuse to save.
4. **Calendar edges:** leap year 12th month (e.g. 1403/12/30 valid, 1404/12/30 invalid), year bounds 1200–1600, month rollover at 1200/01 and 1600/12, Tehran-timezone today.
5. **Output fidelity:** print pagination repeats header/footer/table head and keeps the signature with the last group; print is refused without B Nazanin while Word still downloads; the ZIP is stored and contains the expected OOXML parts and `B Nazanin` fonts.

---

## File Structure

**Pure/utility (Task 1–2)**

| File | Responsibility |
| --- | --- |
| `front/src/utils/review-letter.ts` | Constants, eligibility, source info/merge, draft records, table rules, calendar, model, markup, OOXML files, stored ZIP |
| `front/src/utils/letter-print.ts` | Measured A4 pagination + print window |
| `front/src/utils/letter-style.ts` | Scoped letter/editor CSS |
| `front/public/letters/letterhead.png`, `footer.png` | Letterhead/footer artwork extracted from the prototype |

**Data access (Task 3)**

| File | Responsibility |
| --- | --- |
| `front/src/app/actions/incident_report/getInsuranceSources.ts` | `fetchInsuranceSources(ids)` and `fetchInsuranceEligibleSources()` |
| `front/src/utils/patrol-manager-routes.ts` | `letters()`, `insuranceLetter(ids, from?)` |

**UI (Task 4–5)**

| File | Responsibility |
| --- | --- |
| `front/src/components/patrol/letters/InsuranceLetterView.tsx` | Editor host (loading, draft, fields, rows, preview, actions) |
| `front/src/components/patrol/letters/LetterCalendar.tsx` | Jalali date popup |
| `front/src/components/patrol/letters/LettersIndexView.tsx` | Multi-source selection |
| `front/src/components/patrol/letters/LetterSourceSection.tsx` | Case-page damage items block |
| `front/src/app/patrol-manager/letters/page.tsx` | Internal index route |
| `front/src/app/patrol-manager/letters/[ids]/page.tsx` | Editor route |
| `front/src/components/patrol/editor/ReviewCaseEditor.tsx` | «تهیه نامه بیمه» button |
| `front/src/components/patrol/ReportDetail.tsx` | Source section placement |

**Tests/tools (Task 1, 3, 6)**

| File | Responsibility |
| --- | --- |
| `.workbuddy-ai/tools/review-letter-test.py`, `review-letter.test.mjs` | Pure-module assertions |
| `.workbuddy-ai/tools/panel-routing.test.mjs` | Route builder assertions, letters route not in nav |

---

### Task 1: Letterhead assets + pure letter module

**Files:**
- Create: `front/public/letters/letterhead.png`, `front/public/letters/footer.png`
- Create: `front/src/utils/review-letter.ts`
- Create: `.workbuddy-ai/tools/review-letter-test.py`, `.workbuddy-ai/tools/review-letter.test.mjs`

**Steps:**
- [ ] Extract the two `insuranceLetterhead` data URIs from `Nejat_V52.html` into `front/public/letters/`.
- [ ] Implement `review-letter.ts` with the spec's constants, eligibility, source extraction/merge, draft storage helpers, table rules, calendar, model, markup, `letterDocxFiles` + `storedZipBytes`.
- [ ] Compile `review-letter.ts` + `review-queue.ts` with `tsc` into a temp dir, rewrite the alias import, run `review-letter.test.mjs`.

### Task 2: Browser print pagination and style

**Files:**
- Create: `front/src/utils/letter-print.ts`
- Create: `front/src/utils/letter-style.ts`

**Steps:**
- [ ] Port the prototype's measured pagination (meter 210mm × 296.9mm, row groups, repeated table header, signature with last group).
- [ ] Write the scoped CSS: preview paper, letterhead/meta/table/signature, editor table, calendar, print sheet rules.

### Task 3: Server actions and routes

**Files:**
- Create: `front/src/app/actions/incident_report/getInsuranceSources.ts`
- Modify: `front/src/utils/patrol-manager-routes.ts`
- Modify: `.workbuddy-ai/tools/panel-routing.test.mjs`

**Steps:**
- [ ] `fetchInsuranceSources(ids)` resolves each id from `accident` then `incident_report`, returning `{ id, source?, report?, error? }`.
- [ ] `fetchInsuranceEligibleSources()` lists up to 100 approved/completed reports via `fetchOversightList`, loads details in bounded batches, filters with `letterCanOpen`, returns summaries.
- [ ] Add `letters()` and `insuranceLetter(ids, from?)`; assert values and that `/patrol-manager/letters` is absent from the patrol-manager nav.

### Task 4: Editor components and routes

**Files:**
- Create: `front/src/components/patrol/letters/InsuranceLetterView.tsx`
- Create: `front/src/components/patrol/letters/LetterCalendar.tsx`
- Create: `front/src/components/patrol/letters/LettersIndexView.tsx`
- Create: `front/src/app/patrol-manager/letters/page.tsx`
- Create: `front/src/app/patrol-manager/letters/[ids]/page.tsx`

**Steps:**
- [ ] Build the editor: load/verify sources, draft restore/notices, field groups, calendar, bank select, summary, table editing with confirm delete and review warning, live preview, validation banner, draft status, save/print/Word, unsaved-leave dialog, redirect to archive on ineligible source.
- [ ] Build the internal multi-source index with checkbox selection and validation.
- [ ] Add route hosts with `Suspense`/`PageSkeleton`.

### Task 5: Case page integration

**Files:**
- Create: `front/src/components/patrol/letters/LetterSourceSection.tsx`
- Modify: `front/src/components/patrol/editor/ReviewCaseEditor.tsx`
- Modify: `front/src/components/patrol/ReportDetail.tsx`

**Steps:**
- [ ] Add the «تهیه نامه بیمه» link button for eligible cases.
- [ ] Show the «اقلام خسارت ثبت‌شده» table + incomplete-items warning on eligible cases.

### Task 6: Gates

- [ ] `front/node_modules/.bin/tsc --noEmit`
- [ ] `npm run lint` (no new warnings)
- [ ] `python3 .workbuddy-ai/tools/review-letter-test.py`
- [ ] `python3 .workbuddy-ai/tools/panel-routing-test.py`
- [ ] `python3 .workbuddy-ai/tools/review-center-test.py`, `review-analysis-test.py`, `review-map-geo-test.py`, `review-edit-test.py`
- [ ] `python3 .workbuddy-ai/tools/audit-frontend-actions.py` prints `OK`
- [ ] `python3 .workbuddy-ai/tools/theme-audit.py` delta not positive
- [ ] `git diff --exit-code -- back/models` clean
- [ ] Update SDD ledger and workspace memory
