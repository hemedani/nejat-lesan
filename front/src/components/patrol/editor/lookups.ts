"use client";

import { useEffect, useState } from "react";
import { gets as collisionTypeGets } from "@/app/actions/collision_type/gets";
import { gets as roadDefectGets } from "@/app/actions/road_defect/gets";
import { gets as equipmentDamageGets } from "@/app/actions/equipment_damage/gets";
import { gets as lightStatusGets } from "@/app/actions/light_status/gets";
import { gets as roadSurfaceConditionGets } from "@/app/actions/road_surface_condition/gets";
import { gets as airStatusGets } from "@/app/actions/air_status/gets";
import { gets as incidentSeverityGets } from "@/app/actions/incident_severity/gets";
import { gets as positionGets } from "@/app/actions/position/gets";
import { gets as vehicleTypeGets } from "@/app/actions/vehicle_type/gets";
import { gets as plaqueTypeGets } from "@/app/actions/plaque_type/gets";
import { gets as plaqueUsageGets } from "@/app/actions/plaque_usage/gets";
import { gets as systemGets } from "@/app/actions/system/gets";
import { gets as systemTypeGets } from "@/app/actions/system_type/gets";
import { gets as provinceGets } from "@/app/actions/province/gets";
import { gets as cityGets } from "@/app/actions/city/gets";
import { gets as roadGets } from "@/app/actions/road/gets";
import { gets as trafficZoneGets } from "@/app/actions/traffic_zone/gets";
import { gets as cityZoneGets } from "@/app/actions/city_zone/gets";
import { gets as shoulderStatusGets } from "@/app/actions/shoulder_status/gets";
import { gets as roadSituationGets } from "@/app/actions/road_situation/gets";
import { gets as typeGets } from "@/app/actions/type/gets";
import { gets as rulingTypeGets } from "@/app/actions/ruling_type/gets";
import { gets as colorGets } from "@/app/actions/color/gets";
import { gets as motionDirectionGets } from "@/app/actions/motion_direction/gets";
import { gets as licenceTypeGets } from "@/app/actions/licence_type/gets";
import { gets as faultStatusGets } from "@/app/actions/fault_status/gets";
import { gets as insuranceCoGets } from "@/app/actions/insurance_co/gets";
import { gets as bodyInsuranceCoGets } from "@/app/actions/body_insurance_co/gets";
import { gets as maxDamageSectionGets } from "@/app/actions/max_damage_section/gets";
import { gets as areaUsageGets } from "@/app/actions/area_usage/gets";
import {
  QUESTION_MODEL_LOADERS,
  type AnswerRow,
} from "@/components/org/process/answer-loader";
import type { RefOption } from "@/components/atoms/RefSelect";

export type EditorLookups = Record<string, RefOption[]>;

type GetsAction = (request: {
  set: { page: number; limit: number };
  get: never;
}) => Promise<unknown>;

const toOptions = (body: unknown): RefOption[] => {
  if (!Array.isArray(body)) return [];
  const options: RefOption[] = [];
  for (const row of body) {
    if (!row || typeof row !== "object") continue;
    const id = (row as { _id?: unknown })._id;
    const name = (row as { name?: unknown }).name;
    if (id === undefined || id === null || typeof name !== "string") {
      continue;
    }
    if (!name.trim()) continue;
    options.push({ value: String(id), label: name });
  }
  return options;
};

const load = async (call: GetsAction): Promise<RefOption[]> => {
  try {
    const response = await call({
      set: { page: 1, limit: 200 },
      get: { _id: 1, name: 1 } as never,
    });
    const body = (response as { success?: boolean; body?: unknown })?.body;
    if (!body) return [];
    if (Array.isArray(body)) return toOptions(body);
    return toOptions((body as { rows?: unknown }).rows);
  } catch {
    return [];
  }
};

const DIRECT_LOADERS: Record<string, () => Promise<RefOption[]>> = {
  collision_type: () => load(collisionTypeGets as never),
  road_defect: () => load(roadDefectGets as never),
  equipment_damage: () => load(equipmentDamageGets as never),
  light_status: () => load(lightStatusGets as never),
  road_surface_condition: () => load(roadSurfaceConditionGets as never),
  air_status: () => load(airStatusGets as never),
  incident_severity: () => load(incidentSeverityGets as never),
  position: () => load(positionGets as never),
  vehicle_type: () => load(vehicleTypeGets as never),
  plaque_type: () => load(plaqueTypeGets as never),
  plaque_usage: () => load(plaqueUsageGets as never),
  system: () => load(systemGets as never),
  system_type: () => load(systemTypeGets as never),
  province: () => load(provinceGets as never),
  city: () => load(cityGets as never),
  road: () => load(roadGets as never),
  traffic_zone: () => load(trafficZoneGets as never),
  city_zone: () => load(cityZoneGets as never),
  shoulder_status: () => load(shoulderStatusGets as never),
  road_situation: () => load(roadSituationGets as never),
  type: () => load(typeGets as never),
  ruling_type: () => load(rulingTypeGets as never),
  color: () => load(colorGets as never),
  motion_direction: () => load(motionDirectionGets as never),
  licence_type: () => load(licenceTypeGets as never),
  fault_status: () => load(faultStatusGets as never),
  insurance_co: () => load(insuranceCoGets as never),
  body_insurance_co: () => load(bodyInsuranceCoGets as never),
  max_damage_section: () => load(maxDamageSectionGets as never),
  area_usage: () => load(areaUsageGets as never),
};

const QUESTION_LOADERS: Record<string, () => Promise<RefOption[]>> = {};
for (const [key, loader] of Object.entries(QUESTION_MODEL_LOADERS)) {
  if (key in DIRECT_LOADERS) continue;
  QUESTION_LOADERS[key] = async (): Promise<RefOption[]> => {
    try {
      const rows: AnswerRow[] = await loader();
      return toOptions(rows);
    } catch {
      return [];
    }
  };
}

const LOADERS: Record<string, () => Promise<RefOption[]>> = {
  ...QUESTION_LOADERS,
  ...DIRECT_LOADERS,
};

/**
 * Loads every reference catalogue the editing surface can bind to.
 *
 * Each catalogue is independent, so one refused read leaves only that select
 * empty rather than taking the whole editor down. `QUESTION_MODEL_LOADERS`
 * covers the shared form engine's models that have no dedicated action.
 */
export function useEditorLookups(): EditorLookups {
  const [lookups, setLookups] = useState<EditorLookups>({});

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      Object.entries(LOADERS).map(async ([key, loader]) => {
        return [key, await loader()] as const;
      }),
    ).then((entries) => {
      if (!cancelled) setLookups(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return lookups;
}
