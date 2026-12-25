"use client";

import MyInput from "@/components/atoms/MyInput";
import { Button } from "@/components/atoms/Button";
import { PeopleSection } from "@/components/report/PeopleSection";
import {
  SEX_OPTIONS,
  SelectField,
  SingleRefField,
  IntegerField,
  sexFromSelect,
} from "@/components/patrol/editor/shared";
import type { EditorLookups } from "@/components/patrol/editor/lookups";
import type {
  PedestrianDto,
  PeopleDto,
} from "@/types/report-detail";

export type PeopleEditorChange = {
  people_dtos: PeopleDto[];
  pedestrian_dtos: PedestrianDto[];
};

export function PeopleEditor({
  people,
  pedestrians,
  lookups,
  canEdit,
  onChange,
}: {
  people: PeopleDto[];
  pedestrians: PedestrianDto[];
  lookups: EditorLookups;
  canEdit: boolean;
  onChange: (next: PeopleEditorChange) => void;
}) {
  if (!canEdit) {
    return <PeopleSection people={people} pedestrians={pedestrians} />;
  }

  const setPeople = (people_dtos: PeopleDto[]) => {
    onChange({ people_dtos, pedestrian_dtos: pedestrians });
  };
  const setPedestrians = (pedestrian_dtos: PedestrianDto[]) => {
    onChange({ people_dtos: people, pedestrian_dtos });
  };

  const addPerson = () => setPeople([...people, {}]);
  const updatePerson = (index: number, next: PeopleDto) => {
    setPeople(people.map((person, itemIndex) =>
      itemIndex === index ? next : person
    ));
  };
  const removePerson = (index: number) => {
    if (!window.confirm("این فرد از گزارش حذف شود؟")) return;
    setPeople(people.filter((_, itemIndex) => itemIndex !== index));
  };

  const addPedestrian = () => setPedestrians([...pedestrians, {}]);
  const updatePedestrian = (index: number, next: PedestrianDto) => {
    setPedestrians(pedestrians.map((person, itemIndex) =>
      itemIndex === index ? next : person
    ));
  };
  const removePedestrian = (index: number) => {
    if (!window.confirm("این عابر پیاده از گزارش حذف شود؟")) return;
    setPedestrians(pedestrians.filter((_, itemIndex) => itemIndex !== index));
  };

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-line bg-surface/75 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-semibold text-fg">افراد</h2>
            <span className="text-xs text-fg-faint">
              {people.length.toLocaleString("fa-IR")}
            </span>
          </div>
          <Button size="sm" onClick={addPerson}>
            افزودن فرد
          </Button>
        </div>
        {people.length ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {people.map((person, index) => (
              <PersonCard
                key={index}
                person={person}
                index={index}
                lookups={lookups}
                onChange={(next) => updatePerson(index, next)}
                onRemove={() => removePerson(index)}
              />
            ))}
          </div>
        ) : (
          <p className="text-xs text-fg-faint">فردی ثبت نشده است.</p>
        )}
      </section>

      {pedestrians.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface/75 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h2 className="text-sm font-semibold text-fg">عابران پیاده</h2>
              <span className="text-xs text-fg-faint">
                {pedestrians.length.toLocaleString("fa-IR")}
              </span>
            </div>
            <Button size="sm" onClick={addPedestrian}>
              افزودن عابر پیاده
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {pedestrians.map((pedestrian, index) => (
              <PedestrianCard
                key={index}
                pedestrian={pedestrian}
                index={index}
                lookups={lookups}
                onChange={(next) => updatePedestrian(index, next)}
                onRemove={() => removePedestrian(index)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PersonCard({
  person,
  index,
  lookups,
  onChange,
  onRemove,
}: {
  person: PeopleDto;
  index: number;
  lookups: EditorLookups;
  onChange: (next: PeopleDto) => void;
  onRemove: () => void;
}) {
  const prefix = `editor-person-${index}`;
  const setField = (patch: Partial<PeopleDto>) => {
    onChange({ ...person, ...patch });
  };

  return (
    <article className="rounded-xl border border-line bg-surface-sunken p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-fg">
          فرد {(index + 1).toLocaleString("fa-IR")}
        </span>
        <Button variant="danger" size="sm" onClick={onRemove}>
          حذف فرد
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SingleRefField
          id={`${prefix}-role`}
          label="نقش"
          options={lookups.role ?? []}
          value={person.role}
          onChange={(role) => setField({ role })}
        />
        <SelectField
          id={`${prefix}-sex`}
          label="جنسیت"
          value={person.sex ?? ""}
          options={SEX_OPTIONS}
          placeholder="انتخاب کنید"
          onChange={(value) => setField({ sex: sexFromSelect(value) })}
        />
        <MyInput
          name={`${prefix}-first-name`}
          label="نام"
          value={person.first_name ?? ""}
          onValueChange={(first_name) => setField({ first_name })}
        />
        <MyInput
          name={`${prefix}-last-name`}
          label="نام خانوادگی"
          value={person.last_name ?? ""}
          onValueChange={(last_name) => setField({ last_name })}
        />
        <IntegerField
          name={`${prefix}-age`}
          label="سن"
          value={person.age}
          onChange={(age) => setField({ age })}
        />
        <MyInput
          name={`${prefix}-age-range`}
          label="بازه سنی"
          value={person.age_range ?? ""}
          onValueChange={(age_range) => setField({ age_range })}
        />
        <SingleRefField
          id={`${prefix}-injury-status`}
          label="وضعیت مصدومیت"
          options={lookups.injury_status ?? []}
          value={person.injury_status}
          onChange={(injury_status) => setField({ injury_status })}
        />
        <MyInput
          name={`${prefix}-national-code`}
          label="کد ملی"
          value={person.national_code ?? ""}
          onValueChange={(national_code) => setField({ national_code })}
        />
        <MyInput
          name={`${prefix}-phone`}
          label="تلفن"
          value={person.phone ?? ""}
          onValueChange={(phone) => setField({ phone })}
        />
      </div>
    </article>
  );
}

function PedestrianCard({
  pedestrian,
  index,
  lookups,
  onChange,
  onRemove,
}: {
  pedestrian: PedestrianDto;
  index: number;
  lookups: EditorLookups;
  onChange: (next: PedestrianDto) => void;
  onRemove: () => void;
}) {
  const prefix = `editor-pedestrian-${index}`;
  const setField = (patch: Partial<PedestrianDto>) => {
    onChange({ ...pedestrian, ...patch });
  };

  return (
    <article className="rounded-xl border border-line bg-surface-sunken p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-fg">
          عابر پیاده {(index + 1).toLocaleString("fa-IR")}
        </span>
        <Button variant="danger" size="sm" onClick={onRemove}>
          حذف عابر پیاده
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MyInput
          name={`${prefix}-first-name`}
          label="نام"
          value={pedestrian.first_name ?? ""}
          onValueChange={(first_name) => setField({ first_name })}
        />
        <MyInput
          name={`${prefix}-last-name`}
          label="نام خانوادگی"
          value={pedestrian.last_name ?? ""}
          onValueChange={(last_name) => setField({ last_name })}
        />
        <SelectField
          id={`${prefix}-sex`}
          label="جنسیت"
          value={pedestrian.sex ?? ""}
          options={SEX_OPTIONS}
          placeholder="انتخاب کنید"
          onChange={(value) => setField({ sex: sexFromSelect(value) })}
        />
        <MyInput
          name={`${prefix}-national-code`}
          label="کد ملی"
          value={pedestrian.national_code ?? ""}
          onValueChange={(national_code) => setField({ national_code })}
        />
        <SingleRefField
          id={`${prefix}-injury-type`}
          label="نوع مصدومیت"
          options={lookups.injury_type ?? []}
          value={pedestrian.injury_type}
          onChange={(injury_type) => setField({ injury_type })}
        />
        <SingleRefField
          id={`${prefix}-fault-status`}
          label="وضعیت تقصیر"
          options={lookups.fault_status ?? []}
          value={pedestrian.fault_status}
          onChange={(fault_status) => setField({ fault_status })}
        />
        <SingleRefField
          id={`${prefix}-total-reason`}
          label="علت کل"
          options={lookups.total_reason ?? []}
          value={pedestrian.total_reason}
          onChange={(total_reason) => setField({ total_reason })}
        />
      </div>
    </article>
  );
}
