"use client";

import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";
import { Field, MetricTile, Pill } from "@/components/report/kit";
import {
  accidentFormAnswers,
  formCasualties,
  formOptionLabel,
  formPeopleCount,
  formVehicles,
} from "@/services/accident-form-values";

/**
 * The summary rail's top block: four counts, then the facts a reviewer reads
 * before opening anything else.
 *
 * The counts differ by source because the models do. `accident` records
 * `dead_count` / `injured_count` and carries vehicles and people as embedded DTOs;
 * `incident_report` has none of those, and instead carries the three flags that
 * drive a road-damage workflow. Rendering an accident-shaped rail for a
 * non-accident report would show four zeroes, which reads as "nothing happened"
 * rather than "this model does not record that".
 */
export function ReportSummaryCard({
  report,
  source,
  interCity = false,
}: {
  report: ReportDetailDoc;
  source: ReportSource;
  /** Inter-city organizations have no city; the location fallback shows province only. */
  interCity?: boolean;
}) {
  const answers = accidentFormAnswers(report);
  const derivedCasualties = formCasualties(answers);
  const deadCount = report.dead_count ?? derivedCasualties.dead;
  const injuredCount = report.injured_count ?? derivedCasualties.injured;
  const vehicleCount = report.vehicle_dtos?.length ?? formVehicles(answers).length;
  const peopleCount =
    report.people_dtos != null || report.pedestrian_dtos != null
      ? (report.people_dtos?.length ?? 0) + (report.pedestrian_dtos?.length ?? 0)
      : formPeopleCount(answers);
  const locationText = interCity
    ? report.road?.name ?? report.province?.name
    : report.road?.name ??
      [report.province?.name, report.city?.name].filter(Boolean).join("، ");

  return (
    <section className="rounded-2xl border border-line bg-surface/75 p-4">
      <h2 className="mb-3 text-sm font-semibold text-fg">
        {source === "accident" ? "خلاصه حادثه" : "خلاصه رخداد"}
      </h2>

      {source === "accident" ? (
        <>
          <div className="grid grid-cols-2 gap-1.5">
            <MetricTile
              label="فوتی"
              value={deadCount}
              tone={deadCount > 0 ? "rose" : "neutral"}
            />
            <MetricTile
              label="مجروح"
              value={injuredCount}
              tone={injuredCount > 0 ? "amber" : "neutral"}
            />
            <MetricTile label="خودرو" value={vehicleCount} />
            <MetricTile label="افراد" value={peopleCount} />
          </div>

          <div className="mt-3 space-y-1.5 border-t border-line pt-3">
            <Field label="راه" value={locationText} />
            <Field
              label="کیلومتر"
              value={
                report.kilometer == null
                  ? undefined
                  : `${report.kilometer.toLocaleString("fa-IR")}${
                      report.meter == null ? "" : ` + ${report.meter}`
                    }`
              }
            />
            <Field
              label="نوع برخورد"
              value={
                report.collision_type?.name ??
                formOptionLabel(answers, "collision")
              }
            />
            <Field
              label="شدت"
              value={
                report.incident_severity?.name ??
                formOptionLabel(answers, "severity")
              }
            />
            <Field label="نوع رخداد" value={report.type?.name} />
            <Field
              label="روشنایی"
              value={
                report.light_status?.name ??
                formOptionLabel(answers, "lighting")
              }
            />
            <Field label="وضع هوا" value={formOptionLabel(answers, "weather")} />
            <Field
              label="جهت حرکت"
              value={report.travel_direction ?? formOptionLabel(answers, "direction")}
            />
            <Field
              label="خط / باند"
              value={report.lane?.name ?? formOptionLabel(answers, "lane")}
            />
            <Field
              label="دقت GPS"
              value={
                report.gps_accuracy == null
                  ? undefined
                  : `${report.gps_accuracy.toLocaleString("fa-IR")} متر`
              }
            />
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1.5">
            <RailFlag label="خطر جانی یا تصادف" value={report.is_hazard} />
            <RailFlag label="نیاز به تعمیر" value={report.needs_repair} />
            <RailFlag label="نیاز به پیگیری" value={report.follow_up_required} />
          </div>

          <div className="mt-3 space-y-1.5 border-t border-line pt-3">
            <Field label="راه" value={locationText} />
            <Field
              label="کیلومتر"
              value={
                report.kilometer == null
                  ? undefined
                  : `${report.kilometer.toLocaleString("fa-IR")}${
                      report.meter == null ? "" : ` + ${report.meter}`
                    }`
              }
            />
            <Field label="شدت" value={report.incident_severity?.name} />
            <Field label="موقعیت" value={report.position?.name} />
            <Field label="روشنایی" value={report.light_status?.name} />
            <Field
              label="دقت GPS"
              value={
                report.gps_accuracy == null
                  ? undefined
                  : `${report.gps_accuracy.toLocaleString("fa-IR")} متر`
              }
            />
          </div>
        </>
      )}

      {report.review_status === "returned" && report.review_reason && (
        <p className="tint-amber mt-3 rounded-lg border border-tint-border bg-tint-soft p-2 text-[11px] leading-5 text-tint-fg">
          {report.review_reason}
        </p>
      )}
    </section>
  );
}

function RailFlag({ label, value }: { label: string; value?: boolean }) {
  if (value === undefined || value === null) return null;
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-fg-muted">{label}</span>
      <Pill tone={value ? "amber" : "slate"}>{value ? "بله" : "خیر"}</Pill>
    </div>
  );
}