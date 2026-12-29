"use client";

import { useEffect, useRef, useState } from "react";
import MyInput from "@/components/atoms/MyInput";
import { Field, FieldGrid, joinNames } from "@/components/report/kit";
import { Notice } from "@/components/patrol/ui";
import {
  BoolField,
  DecimalField,
  IntegerField,
  MultiRefField,
  SingleRefField,
} from "@/components/patrol/editor/shared";
import type {
  Ref,
  ReportDetailDoc,
  ReportSource,
} from "@/types/report-detail";
import type { EditorLookups } from "@/components/patrol/editor/lookups";
import { parseKilometerInput } from "@/utils/review-edit";
import { formatJalaliDateTime } from "@/utils/formatters";
import { PatrolDateTimeField } from "@/components/patrol/PatrolDateTimeField";
import {
  accidentFormAnswers,
  formOptionLabel,
} from "@/services/accident-form-values";

type IncidentPayload = NonNullable<ReportDetailDoc["incident_payload"]>;

const LOCK_REASON =
  "ویرایش فیلدهای گزارش فقط در وضعیت «در حال بررسی» امکان‌پذیر است";

const dateText = (value?: string): string | undefined => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? undefined
    : formatJalaliDateTime(date);
};

const boolText = (value?: boolean): string | undefined =>
  value === undefined || value === null ? undefined : value ? "بله" : "خیر";

const refLabel = (ref?: Ref): string | undefined => ref?.name ?? ref?._id;

const multiRefLabels = (refs?: Ref[]): string | undefined =>
  joinNames((refs ?? []).map((ref) => refLabel(ref)));

export function BasicFieldsEditor({
  source,
  draft,
  canEdit,
  lookups,
  interCity = false,
  onChange,
}: {
  source: ReportSource;
  draft: ReportDetailDoc;
  canEdit: boolean;
  lookups: EditorLookups;
  /** Inter-city organizations have no city / city zone / traffic zone. */
  interCity?: boolean;
  onChange: (updater: (draft: ReportDetailDoc) => ReportDetailDoc) => void;
}) {
  const setField = (patch: Partial<ReportDetailDoc>) => {
    onChange((current) => ({ ...current, ...patch }));
  };
  const setIncidentPayload = (patch: Partial<IncidentPayload>) => {
    onChange((current) => ({
      ...current,
      incident_payload: { ...(current.incident_payload ?? {}), ...patch },
    }));
  };

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-line bg-surface/75 p-4">
        <h2 className="mb-3 text-sm font-semibold text-fg">فیلدهای گزارش</h2>
        {!canEdit && (
          <div className="mb-3">
            <Notice tone="amber">{LOCK_REASON}</Notice>
          </div>
        )}
        {canEdit ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {source === "accident" ? (
              <AccidentFields
                draft={draft}
                lookups={lookups}
                interCity={interCity}
                setField={setField}
                setIncidentPayload={setIncidentPayload}
              />
            ) : (
              <IncidentFields
                draft={draft}
                lookups={lookups}
                interCity={interCity}
                setField={setField}
              />
            )}
          </div>
        ) : (
          <ReadOnlyFields source={source} draft={draft} interCity={interCity} />
        )}
      </section>
    </div>
  );
}

type SetField = (patch: Partial<ReportDetailDoc>) => void;

function AccidentFields({
  draft,
  lookups,
  interCity,
  setField,
  setIncidentPayload,
}: {
  draft: ReportDetailDoc;
  lookups: EditorLookups;
  interCity: boolean;
  setField: SetField;
  setIncidentPayload: (patch: Partial<IncidentPayload>) => void;
}) {
  return (
    <>
      <PatrolDateTimeField
        name="editor-date-of-accident"
        label="تاریخ تصادف"
        value={draft.date_of_accident}
        onChange={(value) => setField({ date_of_accident: value })}
      />
      <KilometerFields
        kilometer={draft.kilometer}
        meter={draft.meter}
        onChange={(kilometer, meter) => setField({ kilometer, meter })}
      />
      <IntegerField
        name="editor-dead-count"
        label="تعداد فوتی"
        value={draft.dead_count}
        onChange={(dead_count) => setField({ dead_count })}
      />
      <IntegerField
        name="editor-injured-count"
        label="تعداد مجروح"
        value={draft.injured_count}
        onChange={(injured_count) => setField({ injured_count })}
      />
      <IntegerField
        name="editor-news-number"
        label="شماره خبر"
        value={draft.news_number}
        onChange={(news_number) => setField({ news_number })}
      />
      <BoolField
        label="دارای شاهد"
        checked={draft.has_witness}
        onChange={(has_witness) => setField({ has_witness })}
      />
      <BoolField
        label="حضور پلیس"
        checked={draft.police_present}
        onChange={(police_present) => setField({ police_present })}
      />
      <MyInput
        name="editor-police-expert"
        label="نام کارشناس پلیس"
        value={draft.police_expert_name ?? ""}
        onValueChange={(value) => setField({ police_expert_name: value })}
      />
      <PatrolDateTimeField
        name="editor-police-arrival"
        label="زمان حضور پلیس"
        value={draft.police_arrival_time}
        onChange={(value) => setField({ police_arrival_time: value })}
      />
      <div className="sm:col-span-2 lg:col-span-3">
        <MyInput
          name="editor-officer-cause"
          label="شرح علت توسط مأمور"
          type="textarea"
          rows={3}
          value={draft.officer_cause_description ?? ""}
          onValueChange={(value) =>
            setField({ officer_cause_description: value })}
        />
      </div>

      {draft.incident_type && draft.incident_type !== "accident" && (
        <>
          <div className="sm:col-span-2 lg:col-span-3">
            <MyInput
              name="editor-payload-description"
              label="شرح حادثه"
              type="textarea"
              rows={2}
              value={draft.incident_payload?.description ?? ""}
              onValueChange={(value) =>
                setIncidentPayload({ description: value })}
            />
          </div>
          <BoolField
            label="حادثه خطرناک"
            checked={draft.incident_payload?.is_hazard}
            onChange={(is_hazard) => setIncidentPayload({ is_hazard })}
          />
          <BoolField
            label="نیاز به تعمیر"
            checked={draft.incident_payload?.needs_repair}
            onChange={(needs_repair) => setIncidentPayload({ needs_repair })}
          />
          <BoolField
            label="نیاز به پیگیری"
            checked={draft.incident_payload?.follow_up_required}
            onChange={(follow_up_required) =>
              setIncidentPayload({ follow_up_required })}
          />
          <MyInput
            name="editor-payload-temporary-action"
            label="اقدام موقت"
            value={draft.incident_payload?.temporary_action ?? ""}
            onValueChange={(value) =>
              setIncidentPayload({ temporary_action: value })}
          />
        </>
      )}

      <SingleRefField
        id="editor-accident-collision-type"
        label="نوع برخورد"
        options={lookups.collision_type ?? []}
        value={draft.collision_type}
        onChange={(collision_type) => setField({ collision_type })}
      />
      <SingleRefField
        id="editor-accident-type"
        label="نوع تصادف"
        options={lookups.type ?? []}
        value={draft.type}
        onChange={(type) => setField({ type })}
      />
      <SingleRefField
        id="editor-accident-light-status"
        label="وضعیت روشنایی"
        options={lookups.light_status ?? []}
        value={draft.light_status}
        onChange={(light_status) => setField({ light_status })}
      />
      <MultiRefField
        id="editor-accident-surface-conditions"
        label="وضعیت سطح راه"
        options={lookups.road_surface_condition ?? []}
        value={draft.road_surface_conditions}
        onChange={(road_surface_conditions) =>
          setField({ road_surface_conditions })}
      />
      <MultiRefField
        id="editor-accident-air-statuses"
        label="وضعیت هوا"
        options={lookups.air_status ?? []}
        value={draft.air_statuses}
        onChange={(air_statuses) => setField({ air_statuses })}
      />
      <SingleRefField
        id="editor-accident-road-situation"
        label="وضعیت راه"
        options={lookups.road_situation ?? []}
        value={draft.road_situation}
        onChange={(road_situation) => setField({ road_situation })}
      />
      <SingleRefField
        id="editor-accident-shoulder-status"
        label="وضعیت شانه راه"
        options={lookups.shoulder_status ?? []}
        value={draft.shoulder_status}
        onChange={(shoulder_status) => setField({ shoulder_status })}
      />
      <SingleRefField
        id="editor-accident-province"
        label="استان"
        options={lookups.province ?? []}
        value={draft.province}
        onChange={(province) => setField({ province })}
      />
      {!interCity && (
        <SingleRefField
          id="editor-accident-city"
          label="شهر"
          options={lookups.city ?? []}
          value={draft.city}
          onChange={(city) => setField({ city })}
        />
      )}
      <SingleRefField
        id="editor-accident-road"
        label="راه"
        options={lookups.road ?? []}
        value={draft.road}
        onChange={(road) => setField({ road })}
      />
      {!interCity && (
        <>
          <SingleRefField
            id="editor-accident-traffic-zone"
            label="منطقه ترافیکی"
            options={lookups.traffic_zone ?? []}
            value={draft.traffic_zone}
            onChange={(traffic_zone) => setField({ traffic_zone })}
          />
          <SingleRefField
            id="editor-accident-city-zone"
            label="منطقه شهری"
            options={lookups.city_zone ?? []}
            value={draft.city_zone}
            onChange={(city_zone) => setField({ city_zone })}
          />
        </>
      )}
      <SingleRefField
        id="editor-accident-ruling-type"
        label="نوع رأی"
        options={lookups.ruling_type ?? []}
        value={draft.ruling_type}
        onChange={(ruling_type) => setField({ ruling_type })}
      />
      <MultiRefField
        id="editor-accident-area-usages"
        label="کاربری منطقه"
        options={lookups.area_usage ?? []}
        value={draft.area_usages}
        onChange={(area_usages) => setField({ area_usages })}
      />
      <SingleRefField
        id="editor-accident-croquis-type"
        label="نوع کروکی"
        options={lookups.croquis_type ?? []}
        value={draft.croquis_type}
        onChange={(croquis_type) => setField({ croquis_type })}
      />
    </>
  );
}

function IncidentFields({
  draft,
  lookups,
  interCity,
  setField,
}: {
  draft: ReportDetailDoc;
  lookups: EditorLookups;
  interCity: boolean;
  setField: SetField;
}) {
  return (
    <>
      <PatrolDateTimeField
        name="editor-occurred-at"
        label="زمان وقوع"
        value={draft.occurred_at}
        onChange={(value) => setField({ occurred_at: value })}
      />
      <DecimalField
        name="editor-gps-accuracy"
        label="دقت مکانی (متر)"
        value={draft.gps_accuracy}
        onChange={(gps_accuracy) => setField({ gps_accuracy })}
      />
      <KilometerFields
        kilometer={draft.kilometer}
        meter={draft.meter}
        onChange={(kilometer, meter) => setField({ kilometer, meter })}
      />
      <BoolField
        label="خطرناک"
        checked={draft.is_hazard}
        onChange={(is_hazard) => setField({ is_hazard })}
      />
      <BoolField
        label="نیاز به تعمیر"
        checked={draft.needs_repair}
        onChange={(needs_repair) => setField({ needs_repair })}
      />
      <BoolField
        label="نیاز به پیگیری"
        checked={draft.follow_up_required}
        onChange={(follow_up_required) => setField({ follow_up_required })}
      />
      <div className="sm:col-span-2 lg:col-span-3">
        <MyInput
          name="editor-incident-description"
          label="شرح"
          type="textarea"
          rows={3}
          value={draft.description ?? ""}
          onValueChange={(value) => setField({ description: value })}
        />
      </div>
      <MyInput
        name="editor-incident-temporary-action"
        label="اقدام موقت"
        value={draft.temporary_action ?? ""}
        onValueChange={(value) => setField({ temporary_action: value })}
      />
      <SingleRefField
        id="editor-incident-police-station"
        label="کلانتری"
        options={lookups.police_station ?? []}
        value={draft.police_station}
        onChange={(police_station) => setField({ police_station })}
      />
      <SingleRefField
        id="editor-incident-province"
        label="استان"
        options={lookups.province ?? []}
        value={draft.province}
        onChange={(province) => setField({ province })}
      />
      {!interCity && (
        <SingleRefField
          id="editor-incident-city"
          label="شهر"
          options={lookups.city ?? []}
          value={draft.city}
          onChange={(city) => setField({ city })}
        />
      )}
      <SingleRefField
        id="editor-incident-road"
        label="راه"
        options={lookups.road ?? []}
        value={draft.road}
        onChange={(road) => setField({ road })}
      />
      {!interCity && (
        <>
          <SingleRefField
            id="editor-incident-traffic-zone"
            label="منطقه ترافیکی"
            options={lookups.traffic_zone ?? []}
            value={draft.traffic_zone}
            onChange={(traffic_zone) => setField({ traffic_zone })}
          />
          <SingleRefField
            id="editor-incident-city-zone"
            label="منطقه شهری"
            options={lookups.city_zone ?? []}
            value={draft.city_zone}
            onChange={(city_zone) => setField({ city_zone })}
          />
        </>
      )}
      <SingleRefField
        id="editor-incident-severity"
        label="شدت حادثه"
        options={lookups.incident_severity ?? []}
        value={draft.incident_severity}
        onChange={(incident_severity) => setField({ incident_severity })}
      />
      <SingleRefField
        id="editor-incident-light-status"
        label="وضعیت روشنایی"
        options={lookups.light_status ?? []}
        value={draft.light_status}
        onChange={(light_status) => setField({ light_status })}
      />
      <SingleRefField
        id="editor-incident-road-situation"
        label="وضعیت راه"
        options={lookups.road_situation ?? []}
        value={draft.road_situation}
        onChange={(road_situation) => setField({ road_situation })}
      />
      <SingleRefField
        id="editor-incident-shoulder-status"
        label="وضعیت شانه راه"
        options={lookups.shoulder_status ?? []}
        value={draft.shoulder_status}
        onChange={(shoulder_status) => setField({ shoulder_status })}
      />
      <MultiRefField
        id="editor-incident-road-defects"
        label="خرابی‌های راه"
        options={lookups.road_defect ?? []}
        value={draft.road_defects}
        onChange={(road_defects) => setField({ road_defects })}
      />
      <MultiRefField
        id="editor-incident-equipment-damages"
        label="خسارات تجهیزات"
        options={lookups.equipment_damage ?? []}
        value={draft.equipment_damages}
        onChange={(equipment_damages) => setField({ equipment_damages })}
      />
      <MultiRefField
        id="editor-incident-air-statuses"
        label="وضعیت هوا"
        options={lookups.air_status ?? []}
        value={draft.air_statuses}
        onChange={(air_statuses) => setField({ air_statuses })}
      />
      <MultiRefField
        id="editor-incident-surface-conditions"
        label="وضعیت سطح راه"
        options={lookups.road_surface_condition ?? []}
        value={draft.road_surface_conditions}
        onChange={(road_surface_conditions) =>
          setField({ road_surface_conditions })}
      />
    </>
  );
}

function ReadOnlyFields({
  source,
  draft,
  interCity,
}: {
  source: ReportSource;
  draft: ReportDetailDoc;
  interCity: boolean;
}) {
  const answers = accidentFormAnswers(draft);
  if (source === "accident") {
    return (
      <FieldGrid>
        <Field label="تاریخ تصادف" value={dateText(draft.date_of_accident)} />
        <Field label="کیلومتر" value={draft.kilometer} />
        <Field label="متر" value={draft.meter} />
        <Field label="تعداد فوتی" value={draft.dead_count} />
        <Field label="تعداد مجروح" value={draft.injured_count} />
        <Field label="شماره خبر" value={draft.news_number} />
        <Field label="دارای شاهد" value={boolText(draft.has_witness)} />
        <Field label="حضور پلیس" value={boolText(draft.police_present)} />
        <Field label="نام کارشناس پلیس" value={draft.police_expert_name} />
        <Field
          label="زمان حضور پلیس"
          value={dateText(draft.police_arrival_time)}
        />
        <Field
          label="شرح علت توسط مأمور"
          value={draft.officer_cause_description}
        />
        {draft.incident_type && draft.incident_type !== "accident" && (
          <>
            <Field
              label="شرح حادثه"
              value={draft.incident_payload?.description}
            />
            <Field
              label="حادثه خطرناک"
              value={boolText(draft.incident_payload?.is_hazard)}
            />
            <Field
              label="نیاز به تعمیر"
              value={boolText(draft.incident_payload?.needs_repair)}
            />
            <Field
              label="نیاز به پیگیری"
              value={boolText(draft.incident_payload?.follow_up_required)}
            />
            <Field
              label="اقدام موقت"
              value={draft.incident_payload?.temporary_action}
            />
          </>
        )}
        <Field
          label="نوع برخورد"
          value={
            refLabel(draft.collision_type) ??
            formOptionLabel(answers, "collision")
          }
        />
        <Field label="نوع تصادف" value={refLabel(draft.type)} />
        <Field
          label="شدت تصادف"
          value={
            refLabel(draft.incident_severity) ??
            formOptionLabel(answers, "severity")
          }
        />
        <Field
          label="وضعیت روشنایی"
          value={
            refLabel(draft.light_status) ??
            formOptionLabel(answers, "lighting")
          }
        />
        <Field
          label="وضعیت سطح راه"
          value={multiRefLabels(draft.road_surface_conditions)}
        />
        <Field
          label="وضعیت هوا"
          value={
            multiRefLabels(draft.air_statuses) ??
            formOptionLabel(answers, "weather")
          }
        />
        <Field
          label="وضعیت راه"
          value={refLabel(draft.road_situation)}
        />
        <Field
          label="وضعیت شانه راه"
          value={refLabel(draft.shoulder_status)}
        />
        <Field label="استان" value={refLabel(draft.province)} />
        {!interCity && <Field label="شهر" value={refLabel(draft.city)} />}
        <Field label="راه" value={refLabel(draft.road)} />
        {!interCity && (
          <>
            <Field
              label="منطقه ترافیکی"
              value={refLabel(draft.traffic_zone)}
            />
            <Field label="منطقه شهری" value={refLabel(draft.city_zone)} />
          </>
        )}
        <Field label="نوع رأی" value={refLabel(draft.ruling_type)} />
        <Field
          label="کاربری منطقه"
          value={multiRefLabels(draft.area_usages)}
        />
        <Field label="نوع کروکی" value={refLabel(draft.croquis_type)} />
      </FieldGrid>
    );
  }

  return (
    <FieldGrid>
      <Field label="زمان وقوع" value={dateText(draft.occurred_at)} />
      <Field label="دقت مکانی (متر)" value={draft.gps_accuracy} />
      <Field label="کیلومتر" value={draft.kilometer} />
      <Field label="متر" value={draft.meter} />
      <Field label="خطرناک" value={boolText(draft.is_hazard)} />
      <Field label="نیاز به تعمیر" value={boolText(draft.needs_repair)} />
      <Field
        label="نیاز به پیگیری"
        value={boolText(draft.follow_up_required)}
      />
      <Field label="شرح" value={draft.description} />
      <Field label="اقدام موقت" value={draft.temporary_action} />
      <Field
        label="کلانتری"
        value={refLabel(draft.police_station)}
      />
      <Field label="استان" value={refLabel(draft.province)} />
      {!interCity && <Field label="شهر" value={refLabel(draft.city)} />}
      <Field label="راه" value={refLabel(draft.road)} />
      {!interCity && (
        <>
          <Field label="منطقه ترافیکی" value={refLabel(draft.traffic_zone)} />
          <Field label="منطقه شهری" value={refLabel(draft.city_zone)} />
        </>
      )}
      <Field
        label="شدت حادثه"
        value={refLabel(draft.incident_severity)}
      />
      <Field label="وضعیت روشنایی" value={refLabel(draft.light_status)} />
      <Field label="وضعیت راه" value={refLabel(draft.road_situation)} />
      <Field
        label="وضعیت شانه راه"
        value={refLabel(draft.shoulder_status)}
      />
      <Field
        label="خرابی‌های راه"
        value={multiRefLabels(draft.road_defects)}
      />
      <Field
        label="خسارات تجهیزات"
        value={multiRefLabels(draft.equipment_damages)}
      />
      <Field label="وضعیت هوا" value={multiRefLabels(draft.air_statuses)} />
      <Field
        label="وضعیت سطح راه"
        value={multiRefLabels(draft.road_surface_conditions)}
      />
    </FieldGrid>
  );
}

function KilometerFields({
  kilometer,
  meter,
  onChange,
}: {
  kilometer?: number;
  meter?: number;
  onChange: (kilometer?: number, meter?: number) => void;
}) {
  const externalKm =
    kilometer === undefined || kilometer === null ? "" : String(kilometer);
  const externalMeter =
    meter === undefined || meter === null ? "" : String(meter);
  const [kmText, setKmText] = useState(externalKm);
  const [meterText, setMeterText] = useState(externalMeter);
  const [error, setError] = useState<string | undefined>(undefined);
  const lastKey = useRef(`${externalKm}|${externalMeter}`);

  useEffect(() => {
    const key = `${externalKm}|${externalMeter}`;
    if (key === lastKey.current) return;
    lastKey.current = key;
    setKmText(externalKm);
    setMeterText(externalMeter);
    setError(undefined);
  }, [externalKm, externalMeter]);

  const apply = (nextKm: string, nextMeter: string) => {
    setKmText(nextKm);
    setMeterText(nextMeter);
    if (!nextKm.trim() && !nextMeter.trim()) {
      lastKey.current = "|";
      setError(undefined);
      onChange(undefined, undefined);
      return;
    }
    const parsed = parseKilometerInput(nextKm, nextMeter);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setError(undefined);
    lastKey.current = `${parsed.kilometer ?? ""}|${parsed.meter ?? ""}`;
    onChange(parsed.kilometer, parsed.meter);
  };

  return (
    <>
      <MyInput
        name="editor-kilometer"
        label="کیلومتر"
        value={kmText}
        errMsg={error}
        onValueChange={(value) => apply(value, meterText)}
      />
      <MyInput
        name="editor-meter"
        label="متر"
        value={meterText}
        onValueChange={(value) => apply(kmText, value)}
      />
    </>
  );
}
