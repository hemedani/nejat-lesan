import type { ReportDetailDoc } from "@/types/report-detail";
import { optionLabelFor } from "@/services/process-labels";

/**
 * Reading a form-filed accident.
 *
 * App-filed accidents store their typed relations only where the form binds them
 * (`buildBindings`) — severity, collision, lighting and weather are unbound
 * questions that live in `form_answers` / `dynamic_answers`. The summary rail and
 * the detail page therefore read the answer tree first and fall back to the typed
 * field, so both filing paths render the same Persian facts.
 */

export type FormAnswers = Record<string, unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * The answer tree. Falls back to a flat view of `dynamic_answers` for records
 * that carry only the snapshot rows.
 */
export function accidentFormAnswers(report: ReportDetailDoc): FormAnswers {
  if (isRecord(report.form_answers)) return report.form_answers;
  const flat: FormAnswers = {};
  for (const row of report.dynamic_answers ?? []) {
    if (row.value !== undefined) flat[row.question_key] = row.value;
  }
  return flat;
}

export function formString(
  answers: FormAnswers,
  key: string,
): string | undefined {
  const value = answers[key];
  return typeof value === "string" && value.trim() ? value : undefined;
}

/** The Persian label of a literal/catalog option answer, or the raw value. */
export function formOptionLabel(
  answers: FormAnswers,
  key: string,
): string | undefined {
  const value = formString(answers, key);
  if (!value) return undefined;
  return optionLabelFor(key, value) ?? value;
}

export function formVehicles(answers: FormAnswers): Record<string, unknown>[] {
  return Array.isArray(answers.vehicles)
    ? answers.vehicles.filter(isRecord)
    : [];
}

export function formPedestrians(answers: FormAnswers): Record<string, unknown>[] {
  return Array.isArray(answers.pedestrians)
    ? answers.pedestrians.filter(isRecord)
    : [];
}

export function formPeopleCount(answers: FormAnswers): number {
  let count = 0;
  for (const vehicle of formVehicles(answers)) {
    const drivers = Array.isArray(vehicle.driver)
      ? vehicle.driver.filter(isRecord)
      : [];
    const passengers = Array.isArray(vehicle.passengers)
      ? vehicle.passengers.filter(isRecord)
      : [];
    count += drivers.length + passengers.length;
  }
  count += formPedestrians(answers).length;
  return count;
}

export function formCasualties(answers: FormAnswers): {
  dead: number;
  injured: number;
} {
  let dead = 0;
  let injured = 0;
  const countStatus = (status: unknown) => {
    if (status === "fatal") dead += 1;
    else if (status === "injured" || status === "hospital") injured += 1;
  };

  for (const vehicle of formVehicles(answers)) {
    const drivers = Array.isArray(vehicle.driver) ? vehicle.driver : [];
    for (const driver of drivers) {
      if (isRecord(driver)) countStatus(driver.driver_presence);
    }
    const passengers = Array.isArray(vehicle.passengers)
      ? vehicle.passengers
      : [];
    for (const passenger of passengers) {
      if (isRecord(passenger)) countStatus(passenger.passenger_health);
    }
  }
  for (const pedestrian of formPedestrians(answers)) {
    countStatus(pedestrian.pedestrian_health);
  }
  return { dead, injured };
}
