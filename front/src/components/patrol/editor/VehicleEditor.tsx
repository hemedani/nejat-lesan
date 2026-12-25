"use client";

import MyInput from "@/components/atoms/MyInput";
import { Button } from "@/components/atoms/Button";
import { Pill } from "@/components/report/kit";
import { VehicleSection } from "@/components/report/VehicleSection";
import { UnavailableNote } from "@/components/patrol/ui";
import { PlateInput } from "@/components/patrol/editor/PlateInput";
import {
  SEX_OPTIONS,
  SelectField,
  SingleRefField,
  IntegerField,
  MultiRefField,
  sexFromSelect,
} from "@/components/patrol/editor/shared";
import type { EditorLookups } from "@/components/patrol/editor/lookups";
import type {
  PassengerDto,
  VehicleDto,
} from "@/types/report-detail";
import {
  dateTimeInputValue,
  isoFromDateTimeInput,
} from "@/utils/review-edit";

type DriverDto = NonNullable<VehicleDto["driver"]>;

export function VehicleEditor({
  vehicles,
  lookups,
  canEdit,
  onChange,
}: {
  vehicles: VehicleDto[];
  lookups: EditorLookups;
  canEdit: boolean;
  onChange: (vehicles: VehicleDto[]) => void;
}) {
  if (!canEdit) return <VehicleSection vehicles={vehicles} />;

  const addVehicle = () => {
    onChange([
      ...vehicles,
      { passenger_dtos: [], max_damage_sections: [] },
    ]);
  };

  const replaceVehicle = (index: number, next: VehicleDto) => {
    onChange(vehicles.map((vehicle, itemIndex) =>
      itemIndex === index ? next : vehicle
    ));
  };

  const removeVehicle = (index: number) => {
    if (!window.confirm("این خودرو و سرنشینان آن حذف شوند؟")) return;
    onChange(vehicles.filter((_, itemIndex) => itemIndex !== index));
  };

  return (
    <section className="rounded-2xl border border-line bg-surface/75 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold text-fg">خودروها</h2>
          <span className="text-xs text-fg-faint">
            {vehicles.length.toLocaleString("fa-IR")}
          </span>
        </div>
        <Button size="sm" onClick={addVehicle}>
          افزودن خودرو
        </Button>
      </div>

      {vehicles.length ? (
        <div className="space-y-3">
          {vehicles.map((vehicle, index) => (
            <VehicleCard
              key={index}
              vehicle={vehicle}
              index={index}
              lookups={lookups}
              onChange={(next) => replaceVehicle(index, next)}
              onRemove={() => removeVehicle(index)}
            />
          ))}
        </div>
      ) : (
        <p className="text-xs text-fg-faint">خودرویی ثبت نشده است.</p>
      )}

      <div className="mt-3">
        <UnavailableNote>
          نوع بار و ردیف‌های تفکیکی خسارت خودرو در مدل داده فعلی ذخیره نمی‌شوند.
        </UnavailableNote>
      </div>
    </section>
  );
}

function VehicleCard({
  vehicle,
  index,
  lookups,
  onChange,
  onRemove,
}: {
  vehicle: VehicleDto;
  index: number;
  lookups: EditorLookups;
  onChange: (next: VehicleDto) => void;
  onRemove: () => void;
}) {
  const prefix = `editor-vehicle-${index}`;
  const driver: DriverDto = vehicle.driver ?? {};
  const passengers = vehicle.passenger_dtos ?? [];
  const setField = (patch: Partial<VehicleDto>) => {
    onChange({ ...vehicle, ...patch });
  };
  const setDriver = (patch: Partial<DriverDto>) => {
    setField({ driver: { ...driver, ...patch } });
  };
  const setPassengers = (next: PassengerDto[]) => {
    setField({ passenger_dtos: next });
  };

  return (
    <article className="rounded-xl border border-line bg-surface-sunken p-3">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-fg">
          خودروی {(index + 1).toLocaleString("fa-IR")}
        </span>
        <Button variant="danger" size="sm" onClick={onRemove}>
          حذف خودرو
        </Button>
      </header>

      <PlateInput
        vehicle={vehicle}
        lookups={lookups}
        onChange={onChange}
      />

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SingleRefField
          id={`${prefix}-vehicle-type`}
          label="نوع خودرو"
          options={lookups.vehicle_type ?? []}
          value={vehicle.vehicle_type}
          onChange={(vehicle_type) => setField({ vehicle_type })}
        />
        <SingleRefField
          id={`${prefix}-color`}
          label="رنگ"
          options={lookups.color ?? []}
          value={vehicle.color}
          onChange={(color) => setField({ color })}
        />
        <SingleRefField
          id={`${prefix}-system`}
          label="سیستم"
          options={lookups.system ?? []}
          value={vehicle.system}
          onChange={(system) => setField({ system })}
        />
        <SingleRefField
          id={`${prefix}-system-type`}
          label="نوع سیستم"
          options={lookups.system_type ?? []}
          value={vehicle.system_type}
          onChange={(system_type) => setField({ system_type })}
        />
        <SingleRefField
          id={`${prefix}-plaque-usage`}
          label="کاربری پلاک"
          options={lookups.plaque_usage ?? []}
          value={vehicle.plaque_usage}
          onChange={(plaque_usage) => setField({ plaque_usage })}
        />
        <SingleRefField
          id={`${prefix}-fault-status`}
          label="وضعیت تقصیر"
          options={lookups.fault_status ?? []}
          value={vehicle.fault_status}
          onChange={(fault_status) => setField({ fault_status })}
        />
        <SingleRefField
          id={`${prefix}-final-status`}
          label="وضعیت نهایی"
          options={lookups.final_status ?? []}
          value={vehicle.final_status}
          onChange={(final_status) => setField({ final_status })}
        />
        <SingleRefField
          id={`${prefix}-motion-direction`}
          label="جهت حرکت"
          options={lookups.motion_direction ?? []}
          value={vehicle.motion_direction}
          onChange={(motion_direction) => setField({ motion_direction })}
        />
        <IntegerField
          name={`${prefix}-year`}
          label="سال ساخت"
          value={vehicle.year}
          onChange={(year) => setField({ year })}
        />
        <SingleRefField
          id={`${prefix}-insurance-co`}
          label="بیمه شخصی"
          options={lookups.insurance_co ?? []}
          value={vehicle.insurance_co}
          onChange={(insurance_co) => setField({ insurance_co })}
        />
        <MyInput
          name={`${prefix}-insurance-no`}
          label="شماره بیمه شخصی"
          value={vehicle.insurance_no ?? ""}
          onValueChange={(insurance_no) => setField({ insurance_no })}
        />
        <MyInput
          name={`${prefix}-insurance-date`}
          label="تاریخ بیمه شخصی"
          type="datetime-local"
          value={dateTimeInputValue(vehicle.insurance_date)}
          onValueChange={(value) =>
            setField({ insurance_date: isoFromDateTimeInput(value) })}
        />
        <SingleRefField
          id={`${prefix}-body-insurance-co`}
          label="بیمه بدنه"
          options={lookups.body_insurance_co ?? []}
          value={vehicle.body_insurance_co}
          onChange={(body_insurance_co) => setField({ body_insurance_co })}
        />
        <MyInput
          name={`${prefix}-body-insurance-no`}
          label="شماره بیمه بدنه"
          value={vehicle.body_insurance_no ?? ""}
          onValueChange={(body_insurance_no) =>
            setField({ body_insurance_no })}
        />
        <MyInput
          name={`${prefix}-body-insurance-date`}
          label="تاریخ بیمه بدنه"
          type="datetime-local"
          value={dateTimeInputValue(vehicle.body_insurance_date)}
          onValueChange={(value) =>
            setField({ body_insurance_date: isoFromDateTimeInput(value) })}
        />
        <IntegerField
          name={`${prefix}-warranty-limit`}
          label="سقف تعهد بیمه"
          value={vehicle.insurance_warranty_limit}
          onChange={(insurance_warranty_limit) =>
            setField({ insurance_warranty_limit })}
        />
        <MyInput
          name={`${prefix}-print-number`}
          label="شماره چاپ"
          value={vehicle.print_number ?? ""}
          onValueChange={(print_number) => setField({ print_number })}
        />
        <div className="sm:col-span-2">
          <MultiRefField
            id={`${prefix}-damage-sections`}
            label="قطعات آسیب‌دیده"
            options={lookups.max_damage_section ?? []}
            value={vehicle.max_damage_sections}
            onChange={(max_damage_sections) =>
              setField({ max_damage_sections })}
          />
        </div>
        <MyInput
          name={`${prefix}-damage-section-other`}
          label="سایر قطعات آسیب‌دیده"
          value={vehicle.damage_section_other ?? ""}
          onValueChange={(damage_section_other) =>
            setField({ damage_section_other })}
        />
      </div>

      <div className="mt-3 rounded-xl border border-line bg-surface p-3">
        <h3 className="mb-3 text-xs font-semibold text-fg">راننده</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MyInput
            name={`${prefix}-driver-first-name`}
            label="نام راننده"
            value={driver.first_name ?? ""}
            onValueChange={(first_name) => setDriver({ first_name })}
          />
          <MyInput
            name={`${prefix}-driver-last-name`}
            label="نام خانوادگی راننده"
            value={driver.last_name ?? ""}
            onValueChange={(last_name) => setDriver({ last_name })}
          />
          <SelectField
            id={`${prefix}-driver-sex`}
            label="جنسیت راننده"
            value={driver.sex ?? ""}
            options={SEX_OPTIONS}
            placeholder="انتخاب کنید"
            onChange={(value) => setDriver({ sex: sexFromSelect(value) })}
          />
          <MyInput
            name={`${prefix}-driver-national-code`}
            label="کد ملی راننده"
            value={driver.national_code ?? ""}
            onValueChange={(national_code) => setDriver({ national_code })}
          />
          <MyInput
            name={`${prefix}-driver-phone`}
            label="تلفن راننده"
            value={driver.phone ?? ""}
            onValueChange={(phone) => setDriver({ phone })}
          />
          <MyInput
            name={`${prefix}-driver-licence-number`}
            label="شماره گواهینامه"
            value={driver.licence_number ?? ""}
            onValueChange={(licence_number) => setDriver({ licence_number })}
          />
          <SingleRefField
            id={`${prefix}-driver-licence-type`}
            label="نوع گواهینامه"
            options={lookups.licence_type ?? []}
            value={driver.licence_type}
            onChange={(licence_type) => setDriver({ licence_type })}
          />
          <SingleRefField
            id={`${prefix}-driver-injury-type`}
            label="نوع مصدومیت راننده"
            options={lookups.injury_type ?? []}
            value={driver.injury_type}
            onChange={(injury_type) => setDriver({ injury_type })}
          />
          <SingleRefField
            id={`${prefix}-driver-status`}
            label="وضعیت راننده"
            options={lookups.driver_status ?? []}
            value={driver.driver_status}
            onChange={(driver_status) => setDriver({ driver_status })}
          />
          <SingleRefField
            id={`${prefix}-driver-total-reason`}
            label="علت کل"
            options={lookups.total_reason ?? []}
            value={driver.total_reason}
            onChange={(total_reason) => setDriver({ total_reason })}
          />
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-line bg-surface p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-fg">
            سرنشین‌ها
            <span className="mr-1 font-normal text-fg-faint">
              ({passengers.length.toLocaleString("fa-IR")})
            </span>
          </h3>
          <Button
            variant="neutral"
            size="sm"
            onClick={() => setPassengers([...passengers, {}])}
          >
            افزودن سرنشین
          </Button>
        </div>
        {passengers.length ? (
          <div className="space-y-2">
            {passengers.map((passenger, passengerIndex) => (
              <PassengerCard
                key={passengerIndex}
                passenger={passenger}
                index={`${prefix}-passenger-${passengerIndex}`}
                lookups={lookups}
                onChange={(next) =>
                  setPassengers(passengers.map((item, itemIndex) =>
                    itemIndex === passengerIndex ? next : item
                  ))}
                onRemove={() => {
                  if (!window.confirm("این سرنشین از خودرو حذف شود؟")) return;
                  setPassengers(
                    passengers.filter((_, itemIndex) =>
                      itemIndex !== passengerIndex
                    ),
                  );
                }}
              />
            ))}
          </div>
        ) : (
          <p className="text-xs text-fg-faint">سرنشینی ثبت نشده است.</p>
        )}
      </div>

      {(vehicle.plate_image || vehicle.insurance_image) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {vehicle.plate_image && <Pill>تصویر پلاک ثبت شده</Pill>}
          {vehicle.insurance_image && <Pill>تصویر بیمه ثبت شده</Pill>}
        </div>
      )}
      <p className="mt-2 text-[11px] leading-5 text-fg-faint">
        جایگزینی تصویر پلاک و تصویر بیمه از بخش مستندات انجام می‌شود؛ تصاویر
        فعلی حفظ می‌شوند.
      </p>
    </article>
  );
}

function PassengerCard({
  passenger,
  index,
  lookups,
  onChange,
  onRemove,
}: {
  passenger: PassengerDto;
  index: string;
  lookups: EditorLookups;
  onChange: (next: PassengerDto) => void;
  onRemove: () => void;
}) {
  const setField = (patch: Partial<PassengerDto>) => {
    onChange({ ...passenger, ...patch });
  };

  return (
    <article className="rounded-lg border border-line bg-surface-sunken p-2.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-fg-muted">سرنشین</span>
        <Button variant="danger" size="sm" onClick={onRemove}>
          حذف سرنشین
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <MyInput
          name={`${index}-first-name`}
          label="نام"
          value={passenger.first_name ?? ""}
          onValueChange={(first_name) => setField({ first_name })}
        />
        <MyInput
          name={`${index}-last-name`}
          label="نام خانوادگی"
          value={passenger.last_name ?? ""}
          onValueChange={(last_name) => setField({ last_name })}
        />
        <SelectField
          id={`${index}-sex`}
          label="جنسیت"
          value={passenger.sex ?? ""}
          options={SEX_OPTIONS}
          placeholder="انتخاب کنید"
          onChange={(value) => setField({ sex: sexFromSelect(value) })}
        />
        <MyInput
          name={`${index}-national-code`}
          label="کد ملی"
          value={passenger.national_code ?? ""}
          onValueChange={(national_code) => setField({ national_code })}
        />
        <SingleRefField
          id={`${index}-injury-type`}
          label="نوع مصدومیت"
          options={lookups.injury_type ?? []}
          value={passenger.injury_type}
          onChange={(injury_type) => setField({ injury_type })}
        />
        <SingleRefField
          id={`${index}-fault-status`}
          label="وضعیت تقصیر"
          options={lookups.fault_status ?? []}
          value={passenger.fault_status}
          onChange={(fault_status) => setField({ fault_status })}
        />
        <SingleRefField
          id={`${index}-total-reason`}
          label="علت کل"
          options={lookups.total_reason ?? []}
          value={passenger.total_reason}
          onChange={(total_reason) => setField({ total_reason })}
        />
      </div>
    </article>
  );
}
