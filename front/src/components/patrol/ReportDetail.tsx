"use client";

import type {
  ReportDetailDoc,
  ReportSource,
} from "@/types/report-detail";
import { ReviewActions } from "@/components/patrol/ReviewActions";
import { ResubmitAction } from "@/components/patrol/ResubmitAction";
import { ExpandableReportMap } from "@/components/report/ExpandableReportMap";
import { ReportSummaryCard } from "@/components/report/ReportSummaryCard";
import { VehicleSection } from "@/components/report/VehicleSection";
import { PeopleSection } from "@/components/report/PeopleSection";
import { FacilityDamageSection } from "@/components/report/FacilityDamageSection";
import { AgentAnswersOverview } from "@/components/report/AgentAnswersOverview";
import { AttachmentGallery } from "@/components/report/AttachmentGallery";
import { ReviewTimeline } from "@/components/report/ReviewTimeline";
import { Field } from "@/components/report/kit";
import { Notice, PanelCard } from "@/components/patrol/ui";
import { useReportForm } from "@/services/report-form";
import { BasicFieldsEditor } from "@/components/patrol/editor/BasicFieldsEditor";
import { OfficeEditor } from "@/components/patrol/editor/OfficeEditor";
import { FormAnswersEditor } from "@/components/patrol/editor/FormAnswersEditor";
import { ReviewLocationCard } from "@/components/patrol/editor/ReviewLocationCard";
import { AttachmentEditor } from "@/components/patrol/editor/AttachmentEditor";
import { VehicleEditor } from "@/components/patrol/editor/VehicleEditor";
import { PeopleEditor } from "@/components/patrol/editor/PeopleEditor";
import { DamageEditor } from "@/components/patrol/editor/DamageEditor";
import { LetterSourceSection } from "@/components/patrol/letters/LetterSourceSection";
import type { ReviewEditorController } from "@/components/patrol/editor/ReviewCaseEditor";
import { caseNotice } from "@/utils/review-case";
import { reviewStatusMeta, syncStatusMeta } from "@/utils/patrol-status";
import { formatJalaliDateTime } from "@/utils/formatters";
import { ADMIN_MESSAGES, formatAuditTime } from "@/utils/review-admin";

/**
 * One report, rendered in full.
 *
 * ## Composition, not normalisation
 *
 * The console merges `accident` and `incident_report` into one table, so this page
 * renders both. The two models do **not** share a field list —
 * `incident_report` has no `vehicle_dtos`, no `people_dtos`, no
 * `facility_damage_dtos` and no casualty counts — so an adapter that normalised
 * one into the other would either invent fields the collection does not hold or
 * drop the ones it does. Instead each section declares the sources it applies to
 * and the absent half is simply never reached. A non-accident report therefore
 * shows an answer list where an accident shows vehicles, and neither renders a
 * block of zeroes that would read as "nothing happened".
 *
 * `attachments` is the one field both carry: a dynamic form's `file` fields are
 * evidence whichever kind of report they were filed against, so the gallery sits
 * outside the branch and renders for both.
 *
 * ## Layout — a sticky rail beside scrolling content
 *
 * RTL, so the rail sits on the **right**: the summary, the review actions and the
 * map stay in view while the body scrolls. That is the whole reason for the shape.
 * A single scrolling column pushes the map and the approve/return buttons off the
 * top of the screen exactly when a reviewer has scrolled down to the vehicle
 * cards to decide whether to approve — which is the decision those buttons serve.
 * Below `lg` the rail becomes the first block in flow and stops being sticky,
 * because a 250px rail and a readable content column cannot share a phone.
 *
 * ## One request
 *
 * `report` arrives complete, including the embedded `review_history`. There is no
 * second fetch for the trail and therefore nothing here that can fail on its own.
 */
export function ReportDetail({
  report,
  source,
  organizationId,
  manager,
  archived,
  archiveInfo,
  onRefresh,
  editor,
}: {
  report: ReportDetailDoc;
  source: ReportSource;
  /** Scopes the form-definition read for answer labels. Omitted off the org panels. */
  organizationId?: string;
  /** Org heads and unit heads review exactly like managers do. */
  manager?: boolean;
  /** Superadmin archive state: review actions are replaced by a notice. */
  archived?: boolean;
  archiveInfo?: { reason?: string; by?: string; at?: string } | null;
  onRefresh: () => Promise<void> | void;
  editor?: ReviewEditorController;
}) {
  const isAccident = source === "accident";
  const interCity = report.organization?.organization_type === "inter_city";
  // The saved report is the baseline for reads; `report` is the live draft
  // while an edit is open. The form definition and the reconstructed legacy
  // answers are derived from the baseline so edits never refetch the form.
  const baseline = editor?.baseline ?? report;
  const formState = useReportForm({
    report: baseline,
    source,
    organizationId,
  });
  // A report filed through the form engine carries its own definition id; a
  // legacy accident resolves the organization's active form and rebuilds its
  // answer tree, so both render the same tabbed form page.
  const hasForm = Boolean(report.form_definition_id) || Boolean(formState.form);
  const formPending = isAccident && !report.form_definition_id &&
    formState.loading;
  const notice = caseNotice(report);

  return (
    <div>
      <Header report={report} isAccident={isAccident} />

      {notice && (
        <div className="mt-4">
          <Notice tone={notice.tone}>{notice.message}</Notice>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[16rem_1fr]">
        <div className="space-y-3 lg:sticky lg:top-4">
          <ReportSummaryCard
            report={report}
            source={source}
            interCity={interCity}
          />

          <section className="rounded-2xl border border-line bg-surface/75 p-4">
            <h2 className="mb-3 text-sm font-semibold text-fg">
              {manager ? "اقدامات بررسی" : "اقدام مأمور"}
            </h2>
            {archived ? (
              <Notice tone="amber">
                {ADMIN_MESSAGES.archiveLocked}
                {archiveInfo?.reason ? ` دلیل: ${archiveInfo.reason}` : ""}
                {archiveInfo?.by ? ` · ثبت‌کننده: ${archiveInfo.by}` : ""}
                {archiveInfo?.at
                  ? ` · ${formatAuditTime(archiveInfo.at)}`
                  : ""}
              </Notice>
            ) : manager ? (
              <ReviewActions
                report={report}
                source={source}
                dirty={editor ? editor.dirty : undefined}
                onSaveFirst={editor?.saveFirst}
                onComplete={onRefresh}
              />
            ) : (
              <ResubmitAction report={report} onComplete={onRefresh} />
            )}
          </section>

          {editor ? (
            <ReviewLocationCard
              report={report}
              source={source}
              editor={editor}
            />
          ) : (
            <section className="rounded-2xl border border-line bg-surface/75 p-4">
              <h2 className="mb-3 text-sm font-semibold text-fg">موقعیت</h2>
              <ExpandableReportMap
                location={report.location}
                gps={report.gps_coords}
                gpsAccuracy={report.gps_accuracy}
              />
            </section>
          )}
        </div>

        <div className="space-y-3">
          {/* The insurance letter starts from the saved report, so the source
              items are read from the baseline while an edit draft is open. */}
          <LetterSourceSection
            report={editor?.baseline ?? report}
            source={source}
          />
          {isAccident ? (
            formPending ? (
              <PanelCard>
                <p className="text-xs text-fg-faint">
                  در حال دریافت فرم گزارش…
                </p>
              </PanelCard>
            ) : editor ? (
              hasForm ? (
                <>
                  <FormAnswersEditor
                    ref={editor.formAnswersRef}
                    report={editor.baseline}
                    source={source}
                    organizationId={organizationId}
                    canEdit={editor.canEditFields}
                    onDirtyChange={editor.onAnswersDirtyChange}
                    formState={formState}
                  />
                  <OfficeEditor
                    source={source}
                    draft={editor.draft}
                    canEdit={editor.canEditOffice}
                    dirty={editor.dirty}
                    saving={editor.saving}
                    onChange={editor.update}
                    onSave={editor.openSaveConfirm}
                  />
                </>
              ) : (
                <>
                  <BasicFieldsEditor
                    source={source}
                    draft={editor.draft}
                    canEdit={editor.canEditFields}
                    lookups={editor.lookups}
                    interCity={interCity}
                    onChange={editor.update}
                  />
                  <OfficeEditor
                    source={source}
                    draft={editor.draft}
                    canEdit={editor.canEditOffice}
                    dirty={editor.dirty}
                    saving={editor.saving}
                    onChange={editor.update}
                    onSave={editor.openSaveConfirm}
                  />
                  <VehicleEditor
                    vehicles={editor.draft.vehicle_dtos ?? []}
                    lookups={editor.lookups}
                    canEdit={editor.canEditFields}
                    onChange={(vehicle_dtos) =>
                      editor.update((draft) => ({ ...draft, vehicle_dtos }))}
                  />
                  <PeopleEditor
                    people={editor.draft.people_dtos ?? []}
                    pedestrians={editor.draft.pedestrian_dtos ?? []}
                    lookups={editor.lookups}
                    canEdit={editor.canEditFields}
                    onChange={(next) =>
                      editor.update((draft) => ({ ...draft, ...next }))}
                  />
                  <DamageEditor
                    damages={editor.draft.facility_damage_dtos ?? []}
                    lookups={editor.lookups}
                    canEdit={editor.canEditFields}
                    onChange={(facility_damage_dtos) =>
                      editor.update((draft) => ({
                        ...draft,
                        facility_damage_dtos,
                      }))}
                  />
                </>
              )
            ) : hasForm ? (
              <>
                <FormAnswersEditor
                  report={baseline}
                  source={source}
                  organizationId={organizationId}
                  canEdit={false}
                  onDirtyChange={noDirtyChange}
                  formState={formState}
                  readOnly
                />
                <OfficeEditor
                  source={source}
                  draft={report}
                  canEdit={false}
                  onChange={() => {}}
                />
              </>
            ) : (
              <>
                <AccidentContext report={report} />
                <VehicleSection vehicles={report.vehicle_dtos} />
                <PeopleSection
                  people={report.people_dtos}
                  pedestrians={report.pedestrian_dtos}
                />
                <FacilityDamageSection
                  damages={report.facility_damage_dtos}
                />
                <OfficeEditor
                  source={source}
                  draft={report}
                  canEdit={false}
                  onChange={() => {}}
                />
              </>
            )
          ) : (
            <>
              <ReportContext report={report} interCity={interCity} />
              {editor ? (
                <>
                  <BasicFieldsEditor
                    source={source}
                    draft={editor.draft}
                    canEdit={editor.canEditFields}
                    lookups={editor.lookups}
                    interCity={interCity}
                    onChange={editor.update}
                  />
                  <OfficeEditor
                    source={source}
                    draft={editor.draft}
                    canEdit={editor.canEditOffice}
                    dirty={editor.dirty}
                    saving={editor.saving}
                    onChange={editor.update}
                    onSave={editor.openSaveConfirm}
                  />
                  <FormAnswersEditor
                    ref={editor.formAnswersRef}
                    report={editor.baseline}
                    source={source}
                    organizationId={organizationId}
                    canEdit={editor.canEditFields}
                    onDirtyChange={editor.onAnswersDirtyChange}
                  />
                </>
              ) : (
                <OfficeEditor
                  source={source}
                  draft={report}
                  canEdit={false}
                  onChange={() => {}}
                />
              )}
            </>
          )}

          {/* Both kinds of report file evidence through the same relation, so the
              gallery sits outside the branch rather than in the accident half. It
              renders nothing on its own when a report has no attachments. */}
          {editor ? (
            <AttachmentEditor
              attachments={editor.draft.attachments ?? []}
              canEdit={editor.canEditOffice}
              onChange={(attachments) =>
                editor.update((draft) => ({ ...draft, attachments }))
              }
            />
          ) : (
            <AttachmentGallery attachments={report.attachments} />
          )}

          <AgentAnswersOverview
            report={baseline}
            source={source}
            organizationId={organizationId}
            formState={formState}
          />

          <ReviewTimeline history={report.review_history} />
        </div>
      </div>
    </div>
  );
}

function Header({
  report,
  isAccident,
}: {
  report: ReportDetailDoc;
  isAccident: boolean;
}) {
  const lastEdit = when(report.updatedAt);

  return (
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div>
        <p className="text-xs text-brand-fg">
          گزارش گشت · {isAccident ? "تصادف" : report.form_title || "رخداد"}
        </p>
        <h1 className="mt-1 text-xl font-bold text-fg">
          {report.report_id || `#${report.serial ?? report._id.slice(-6)}`}
        </h1>
        <p className="mt-1.5 text-xs text-fg-faint">
          {[
            officerName(report),
            report.patrol_unit?.name || report.patrol_unit?.code,
            when(
              report.reported_at ??
                report.occurred_at ??
                report.synced_at ??
                report.date_of_accident,
            ),
            lastEdit ? `آخرین ویرایش: ${lastEdit}` : undefined,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <StatusLine report={report} />
    </header>
  );
}

function StatusLine({ report }: { report: ReportDetailDoc }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {report.review_status && (
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10px] ${reviewStatusMeta[report.review_status].className}`}
        >
          {reviewStatusMeta[report.review_status].label}
        </span>
      )}
      {report.sync_status && (
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10px] ${syncStatusMeta[report.sync_status].className}`}
        >
          {syncStatusMeta[report.sync_status].label}
        </span>
      )}
      {report.submitted_from?.app_version && (
        <span
          className="rounded-full border border-line bg-surface-sunken px-2.5 py-0.5 text-[10px] text-fg-muted"
          dir="ltr"
        >
          {report.submitted_from.app_version}
        </span>
      )}
    </div>
  );
}

/** The accident-only blocks: police attendance and the officer's own account. */
function AccidentContext({ report }: { report: ReportDetailDoc }) {
  const hasPolice =
    report.police_present !== undefined ||
    report.police_expert_name ||
    report.police_arrival_time;

  if (!hasPolice && !report.officer_cause_description) return null;

  return (
    <section className="rounded-2xl border border-line bg-surface/75 p-4">
      <h2 className="mb-3 text-sm font-semibold text-fg">شرح و حضور پلیس</h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Field label="حضور پلیس" value={yesNo(report.police_present)} />
        <Field label="کارشناس پلیس" value={report.police_expert_name} />
        <Field label="زمان حضور" value={when(report.police_arrival_time)} />
      </div>
      {report.officer_cause_description && (
        <p className="mt-2.5 rounded-xl bg-surface-sunken p-3 text-sm leading-7 text-fg">
          {report.officer_cause_description}
        </p>
      )}
    </section>
  );
}

/** The blocks both models share. */
function ReportContext({
  report,
  interCity = false,
}: {
  report: ReportDetailDoc;
  interCity?: boolean;
}) {
  const location = interCity
    ? report.province?.name
    : [report.province?.name, report.city?.name].filter(Boolean).join("، ");

  return (
    <section className="rounded-2xl border border-line bg-surface/75 p-4">
      <h2 className="mb-3 text-sm font-semibold text-fg">زمینه گزارش</h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Field label="واحد گشت" value={report.patrol_unit?.name ?? report.patrol_unit?.code} />
        <Field label="خودرو" value={report.vehicle?.plaque_no} ltr />
        <Field label="جهت حرکت" value={report.travel_direction} />
        <Field label={interCity ? "استان" : "استان / شهر"} value={location} />
        <Field label="ایستگاه پلیس" value={report.police_station?.name} />
        <Field label="سازمان" value={report.organization?.name} />
      </div>
    </section>
  );
}

const noDirtyChange = () => {};

const officerName = (report: ReportDetailDoc): string | undefined =>
  [report.officer?.first_name, report.officer?.last_name]
    .filter(Boolean)
    .join(" ")
    .trim() || undefined;

const when = (value?: string): string | undefined => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : formatJalaliDateTime(date);
};

const yesNo = (value?: boolean): string | undefined =>
  value === undefined || value === null ? undefined : value ? "بله" : "خیر";