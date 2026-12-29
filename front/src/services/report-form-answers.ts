import type {
  AnswerTree,
  AnswerValue,
  FieldNode,
  FormDefinition,
} from "@forms";
import {
  findNode,
  isEmptyAnswer,
  LEGACY_ACCIDENT_OPTION_ALIASES,
  mergeReferenceOptions,
  normalizeLiteralAnswers,
  rebuildAnswers,
  resolvePath,
  walkNodes,
} from "@forms";
import type { ReferenceOptionMap } from "@/components/org/forms/FormRenderer";
import type { ReportDetailDoc } from "@/types/report-detail";
import { isDateOnlyInstant, tehranWallClock } from "@/utils/tehran-time";

/**
 * Reconstructing an answer tree for a legacy accident report.
 *
 * A report filed through the form engine stores `form_answers` directly. An
 * older report stores only `dynamic_answers` snapshot rows and/or typed columns
 * (`date_of_accident`, `travel_direction`, `position`, `type`, …). To render it
 * with the same tabbed form as a form-filed report, its answers have to be
 * rebuilt against the organization's active definition and mapped onto that
 * definition's option values.
 *
 * Pure and dependency-free apart from the shared form engine, so the mapping
 * can be tested against real documents without React or a server action.
 */

const pad2 = (value: number): string => String(value).padStart(2, "0");

/** Persian text normalisation shared by every legacy value matcher. */
export const normaliseText = (value: string): string =>
  value
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\u200e\u200f\s]+/g, " ")
    .replace(/[-–—_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Word-level key that also ignores the connector «به» and dash variants:
 * «اهواز - بندر امام» and «اهواز به بندر امام» both become «اهواز بندر امام».
 */
export const tokenKey = (value: string): string =>
  normaliseText(value)
    .split(" ")
    .filter((token) => token.length > 0 && token !== "به")
    .join(" ");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const fieldNode = (
  definition: FormDefinition,
  key: string,
): FieldNode | undefined => {
  const node = findNode(definition, key);
  return node?.kind === "field" ? (node as FieldNode) : undefined;
};

/** Set a value at a concrete instance path (`vehicles[0].plateType`). */
const setAtPath = (
  root: Record<string, unknown>,
  path: string,
  value: unknown,
): void => {
  const segments = path.split(".").map((part) => {
    const match = /^([^\[\]]+)(?:\[(\d+)\])?$/.exec(part);
    if (!match) return { key: part, index: undefined as number | undefined };
    return {
      key: match[1],
      index: match[2] === undefined ? undefined : Number(match[2]),
    };
  });
  const tokens: Array<string | number> = [];
  for (const segment of segments) {
    tokens.push(segment.key);
    if (segment.index !== undefined) tokens.push(segment.index);
  }
  let container: Record<string | number, unknown> | unknown[] = root;
  for (let pos = 0; pos < tokens.length - 1; pos++) {
    const token = tokens[pos];
    const next = tokens[pos + 1];
    let existing = (container as Record<string | number, unknown>)[token];
    if (typeof next === "number") {
      if (!Array.isArray(existing)) {
        existing = [];
        (container as Record<string | number, unknown>)[token] = existing;
      }
    } else if (!isRecord(existing)) {
      existing = {};
      (container as Record<string | number, unknown>)[token] = existing;
    }
    container = existing as Record<string | number, unknown> | unknown[];
  }
  (container as Record<string | number, unknown>)[tokens[tokens.length - 1]] =
    value;
};

/** Map a literal answer (value, label, alias, or loose token match). */
export function mapLiteralValue(
  field: FieldNode,
  raw: string,
  aliasKey: string,
  fieldKey: string,
): string {
  if (field.options?.kind !== "literal") return raw;
  const items = field.options.items ?? [];
  if (items.length === 0) return raw;
  const byValue = new Set(items.map((item) => item.value));
  if (byValue.has(raw)) return raw;

  const normalised = normaliseText(raw);
  const aliases =
    LEGACY_ACCIDENT_OPTION_ALIASES[aliasKey] ??
    LEGACY_ACCIDENT_OPTION_ALIASES[fieldKey] ??
    {};
  for (const [label, value] of Object.entries(aliases)) {
    if (normaliseText(label) === normalised && byValue.has(value)) return value;
  }
  for (const item of items) {
    if (normaliseText(item.label) === normalised) return item.value;
  }
  const key = tokenKey(raw);
  for (const item of items) {
    if (tokenKey(item.label) === key || tokenKey(item.value) === key) {
      return item.value;
    }
  }
  return raw;
}

/** Map a reference answer (an id, or a legacy label/name) onto option ids. */
export function mapReferenceValue(
  field: FieldNode,
  raw: AnswerValue,
  referenceOptions: ReferenceOptionMap,
): AnswerValue {
  if (field.options?.kind !== "reference") return raw;
  const options = referenceOptions[field.options.model] ?? [];
  const merged = mergeReferenceOptions(
    field.options,
    options.map((option) => ({ value: option._id, label: option.name })),
  );
  if (merged.length === 0) return raw;
  const byId = new Set(merged.map((item) => item.value));
  const byName = new Map(
    merged.map((item) => [normaliseText(item.label), item.value]),
  );
  const byTokens = new Map(
    merged.map((item) => [tokenKey(item.label), item.value]),
  );
  const mapOne = (value: unknown): unknown => {
    if (typeof value !== "string" || !value.trim()) return value;
    if (byId.has(value)) return value;
    const name = byName.get(normaliseText(value));
    if (name) return name;
    const tokens = byTokens.get(tokenKey(value));
    if (tokens) return tokens;
    return value;
  };
  if (Array.isArray(raw)) return raw.map(mapOne) as AnswerValue;
  return mapOne(raw) as AnswerValue;
}

/** Map every reference answer in the tree onto the current option ids. */
export function mapReferenceAnswers(
  definition: FormDefinition,
  tree: AnswerTree,
  referenceOptions: ReferenceOptionMap,
): AnswerTree {
  const updates: Array<{ path: string; value: AnswerValue }> = [];
  walkNodes(definition, tree, (node, meta) => {
    if (node.kind !== "field") return;
    const field = node as FieldNode;
    if (field.options?.kind !== "reference") return;
    const current = resolvePath(tree, meta.instancePath)[0];
    if (isEmptyAnswer(current)) return;
    const mapped = mapReferenceValue(field, current, referenceOptions);
    if (JSON.stringify(mapped) !== JSON.stringify(current)) {
      updates.push({ path: meta.instancePath, value: mapped });
    }
  });
  if (updates.length === 0) return tree;
  const next = JSON.parse(JSON.stringify(tree)) as Record<string, unknown>;
  for (const update of updates) {
    setAtPath(next, update.path, update.value);
  }
  return next as AnswerTree;
}

/** `{type:"Point", coordinates:[lng,lat]}` / `{latitude, longitude}` → coords. */
export function coordinatesOf(
  point: unknown,
): { latitude: number; longitude: number } | undefined {
  if (!isRecord(point)) return undefined;
  let lat = point.latitude ?? point.lat;
  let lng = point.longitude ?? point.lng;
  if (
    (typeof lat !== "number" || typeof lng !== "number") &&
    point.type === "Point" && Array.isArray(point.coordinates)
  ) {
    lng = point.coordinates[0];
    lat = point.coordinates[1];
  }
  if (
    typeof lat !== "number" || typeof lng !== "number" ||
    !Number.isFinite(lat) || !Number.isFinite(lng)
  ) return undefined;
  return { latitude: lat, longitude: lng };
}

/**
 * Fill fields the legacy report already knows from its typed columns.
 *
 * Only empty answers are seeded: a value recovered from `dynamic_answers` (or
 * a stored `form_answers` tree) always wins over the typed fallback.
 */
export function seedFromTypedFields(
  definition: FormDefinition,
  tree: AnswerTree,
  report: ReportDetailDoc,
  referenceOptions: ReferenceOptionMap,
): AnswerTree {
  const updates: Array<{ path: string; value: AnswerValue }> = [];
  const isEmptyAt = (key: string): boolean =>
    isEmptyAnswer(resolvePath(tree, key)[0]);
  const seed = (key: string, value: AnswerValue | undefined): void => {
    if (value === undefined || value === null || value === "") return;
    if (!isEmptyAt(key)) return;
    updates.push({ path: key, value });
  };

  const dateField = fieldNode(definition, "date_of_accident");
  if (dateField?.type === "date") {
    const source = report.date_of_accident ?? report.reported_at ??
      report.occurred_at;
    if (source) {
      const wall = tehranWallClock(source);
      if (wall) {
        seed(
          "date_of_accident",
          `${wall.year}-${pad2(wall.month)}-${pad2(wall.day)}`,
        );
      }
    }
  }

  const timeField = fieldNode(definition, "time_of_accident");
  if (
    timeField?.type === "time" && report.date_of_accident &&
    !isDateOnlyInstant(report.date_of_accident)
  ) {
    const wall = tehranWallClock(report.date_of_accident);
    if (wall) {
      seed("time_of_accident", `${pad2(wall.hour)}:${pad2(wall.minute)}`);
    }
  }

  const directionField = fieldNode(definition, "direction");
  if (directionField && report.travel_direction) {
    seed(
      "direction",
      mapLiteralValue(
        directionField,
        report.travel_direction,
        "direction",
        "direction",
      ),
    );
  }

  const laneField = fieldNode(definition, "lane");
  if (laneField) {
    const laneId = report.position?._id ?? report.lane?._id;
    if (laneId) {
      seed("lane", mapReferenceValue(laneField, laneId, referenceOptions));
    }
  }

  const severityField = fieldNode(definition, "severity");
  if (severityField) {
    const severityId = report.type?._id ?? report.incident_severity?._id;
    if (severityId) {
      seed(
        "severity",
        mapReferenceValue(severityField, severityId, referenceOptions),
      );
    }
  }

  const collisionField = fieldNode(definition, "collision");
  if (collisionField && report.collision_type?._id) {
    seed(
      "collision",
      mapReferenceValue(
        collisionField,
        report.collision_type._id,
        referenceOptions,
      ),
    );
  }

  const lightingField = fieldNode(definition, "lighting");
  if (lightingField && report.light_status?._id) {
    seed(
      "lighting",
      mapReferenceValue(
        lightingField,
        report.light_status._id,
        referenceOptions,
      ),
    );
  }

  const weatherField = fieldNode(definition, "weather");
  if (weatherField && Array.isArray(report.air_statuses)) {
    const ids = report.air_statuses
      .map((status) => status?._id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    if (ids.length > 0) {
      const mapped = mapReferenceValue(weatherField, ids, referenceOptions);
      seed("weather", Array.isArray(mapped) && mapped.length > 0 ? mapped : ids);
    }
  }

  if (report.officer_cause_description) {
    seed("notes", report.officer_cause_description);
  }

  const coordsField = fieldNode(definition, "incident_coords");
  if (coordsField?.type === "location") {
    const coords = coordinatesOf(report.location) ??
      coordinatesOf(report.gps_coords);
    if (coords) seed("incident_coords", coords as unknown as AnswerValue);
  }

  if (updates.length === 0) return tree;
  const next = JSON.parse(JSON.stringify(tree)) as Record<string, unknown>;
  for (const update of updates) {
    setAtPath(next, update.path, update.value);
  }
  return next as AnswerTree;
}

/**
 * The answer tree a report starts with.
 *
 * A form-filed report keeps its stored tree verbatim (labels included — the
 * editor normalises them on save). A legacy report is rebuilt from its snapshot
 * rows and then topped up from its typed columns.
 */
export function buildReportAnswers({
  report,
  definition,
  referenceOptions,
  bound,
}: {
  report: ReportDetailDoc;
  definition: FormDefinition;
  referenceOptions: ReferenceOptionMap;
  bound: boolean;
}): AnswerTree {
  if (bound) return (report.form_answers ?? {}) as AnswerTree;

  const rows = Array.isArray(report.dynamic_answers)
    ? report.dynamic_answers
    : [];
  let tree: AnswerTree = rows.length > 0
    ? rebuildAnswers(definition, rows)
    : {};
  tree = normalizeLiteralAnswers(
    definition,
    tree,
    LEGACY_ACCIDENT_OPTION_ALIASES,
  );
  tree = mapReferenceAnswers(definition, tree, referenceOptions);
  tree = seedFromTypedFields(definition, tree, report, referenceOptions);
  return tree;
}
