/**
 * -----------------------------------------------------------------------------
 * FILE: src/app/models/accident/add/add.fn.ts
 * -----------------------------------------------------------------------------
 * DESCRIPTION:
 * This function handles the logic for creating a new accident record. It
 * separates the pure data from the relational IDs and uses Lesan's `insertOne`
 * to create the document and handle all relational links automatically.
 */
import { type ActFn, ObjectId, TInsertRelations } from "@deps";
import { accident, coreApp, form_definition } from "../../../mod.ts";
import type { FormDefinition } from "@forms";
import type { MyContext } from "@lib";
import { accident_relations } from "@model";
import { throwError } from "@lib";
import { resolveFilingOrgId } from "../reportScope.ts";
import { resolveUserOrgId } from "../../form_definition/helpers.ts";
import { resolveReportGeography } from "../../shared/reportGeography.ts";
import { resolveManualReferences } from "../../shared/manualReferenceAnswers.ts";
import {
	findCityZoneForPoint,
	type PointGeometry,
} from "../../shared/cityZoneLookup.ts";
import {
	combineTehranDateTime,
	parseClockTime,
	TEHRAN_OFFSET_MS,
} from "../../shared/reportBackfillMapping.ts";

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const LOCAL_DATE_TIME_PATTERN =
	/^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{1,2})(?::\d{1,2}(?:\.\d+)?)?$/;

/**
 * The form's own clock answer (`time_of_accident`), wherever the filing build
 * put it: top-level (legacy wizard), `form_answers`, or `dynamic_answers`.
 */
const accidentTimeAnswer = (doc: Record<string, any>): string | undefined => {
	const read = (candidate: unknown): string | undefined => {
		if (typeof candidate === "string" && parseClockTime(candidate)) {
			return candidate;
		}
		if (candidate && typeof candidate === "object") {
			const value = (candidate as { value?: unknown }).value;
			if (typeof value === "string" && parseClockTime(value)) return value;
		}
		return undefined;
	};
	const direct = read(doc.time_of_accident);
	if (direct) return direct;
	const flat = doc.form_answers;
	if (flat && typeof flat === "object") {
		const fromFlat = read((flat as Record<string, unknown>)["time_of_accident"]);
		if (fromFlat) return fromFlat;
	}
	const dynamic = doc.dynamic_answers;
	if (Array.isArray(dynamic)) {
		for (const row of dynamic) {
			if (!row || typeof row !== "object") continue;
			if (
				(row as { question_key?: unknown }).question_key !==
					"time_of_accident"
			) {
				continue;
			}
			const fromRow = read(row) ??
				read((row as { answer_name?: unknown }).answer_name);
			if (fromRow) return fromRow;
		}
	}
	return undefined;
};

export const addFn: ActFn = async (body) => {
	const { set, get } = body.details;
	const { user }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	// --- 0. Sync-status claim and officer attribution --------------------------
	// A client may *assert* `draft` or `queued` — those are its own queue states —
	// but never a state only the server can witness. What the server actually
	// records for an app submission is decided in 1c below, where the arrival is.
	if (user.level === "Patrol") {
		const requestedStatus = set.sync_status || "queued";
		if (!["draft", "queued"].includes(requestedStatus)) {
			throwError(
				"مأمور گشت تنها می‌تواند گزارش با وضعیت draft یا queued ثبت کند",
			);
		}
		// Officer attribution is server-enforced for Patrol: they may only
		// create reports under their own id (never another officer's).
		if (set.officerId && set.officerId !== user._id.toString()) {
			throwError("مأمور گشت نمی‌تواند گزارش را به مأمور دیگری نسبت دهد");
		}
		set.officerId = user._id.toString();
	}

	// --- 0b. Incident type default + per-type validation ---
	// Legacy/docs without incident_type are accidents.
	const incidentType = set.incident_type || "accident";

	if (incidentType !== "accident") {
		// No field is hard-required: each organization designs its own
		// registration process (accident_process) and decides which fields its
		// officers must record. The server only guards type purity below.
		const forbidden: string[] = [];
		if (set.vehicle_dtos) forbidden.push("مشخصات خودروها");
		if (set.pedestrian_dtos) forbidden.push("عابران پیاده");
		if (set.people_dtos) forbidden.push("افراد");
		if (set.facility_damage_dtos) forbidden.push("خسارت تجهیزات");
		if (set.collisionTypeId) forbidden.push("نوع برخورد");
		if (set.typeId) forbidden.push("نوع تصادف");
		if (forbidden.length > 0) {
			throwError(
				`فیلدهای اختصاصی تصادف برای این نوع رخداد مجاز نیستند: ${
					forbidden.join("، ")
				}`,
			);
		}
	}

	// --- 0c. Idempotency by client_report_uuid ---
	// A retried submission must return the existing report before manual
	// reference choices are materialized into catalog rows.
	const clientReportUuid = set.client_report_uuid as string | undefined;
	if (clientReportUuid) {
		const existing = await accident.findOne({
			filters: { client_report_uuid: clientReportUuid },
			projection: get,
		});
		if (existing) return existing;
	}

	// --- 0d. Resolve form + manual reference choices ---
	type FormRecord = {
		_id?: ObjectId;
		name?: string;
		icon?: string;
		form_kind?: string;
		version?: number;
		definition?: FormDefinition;
	};
	let formRecord: FormRecord | null = null;
	if (set.form_definition_id) {
		const actorOrgId = user.level === "Patrol"
			? await resolveUserOrgId(user._id)
			: null;
		const found = await form_definition.findOne({
			filters: {
				_id: new ObjectId(set.form_definition_id as string),
				status: "active",
				...(actorOrgId
					? { "organization._id": new ObjectId(actorOrgId) }
					: {}),
			},
			projection: {
				_id: 1,
				name: 1,
				icon: 1,
				form_kind: 1,
				version: 1,
				definition: 1,
			},
		}) as FormRecord | null;
		if (!found) return throwError("فرم فعال یافت نشد");
		if ((found.form_kind ?? "accident") !== "accident") {
			return throwError("این فرم برای گزارش تصادف نیست");
		}
		formRecord = found;
	}
	const requestData = formRecord?.definition
		? (await resolveManualReferences({
			definition: formRecord.definition,
			payload: set,
			user,
		})).payload
		: set;

	// --- 1. Separate Relational IDs from the Pure Document Data ---
	const {
		officerId,
		patrolUnitId,
		vehicleId,
		laneId,
		policeStationId,
		croquisTypeId,
		provinceId,
		cityId,
		roadId,
		trafficZoneId,
		cityZoneId,
		typeId,
		positionId,
		rulingTypeId,
		lightStatusId,
		collisionTypeId,
		incidentSeverityId,
		roadSituationId,
		roadRepairTypeId,
		shoulderStatusId,
		areaUsagesIds,
		airStatusesIds,
		roadDefectsIds,
		humanReasonsIds,
		vehicleReasonsIds,
		equipmentDamagesIds,
		roadSurfaceConditionsIds,
		attachmentsIds,
		client_report_uuid,
		form_definition_id,
		form_version,
		form_answers,
		...restOfDoc
	} = requestData;

	// --- Extract image ObjectIds for attachment linking from restOfDoc ---
	const attachmentIds: string[] = [];
	if (restOfDoc.plate_image) {
		attachmentIds.push(restOfDoc.plate_image as string);
	}
	if (restOfDoc.insurance_image) {
		attachmentIds.push(restOfDoc.insurance_image as string);
	}
	if (restOfDoc.vehicle_dtos && Array.isArray(restOfDoc.vehicle_dtos)) {
		for (const vehicle of restOfDoc.vehicle_dtos) {
			if (vehicle.plate_image) {
				attachmentIds.push(vehicle.plate_image as string);
			}
			if (vehicle.insurance_image) {
				attachmentIds.push(vehicle.insurance_image as string);
			}
		}
	}
	if (
		restOfDoc.facility_damage_dtos &&
		Array.isArray(restOfDoc.facility_damage_dtos)
	) {
		for (const facility of restOfDoc.facility_damage_dtos) {
			if (facility.images && Array.isArray(facility.images)) {
				for (const img of facility.images) {
					attachmentIds.push(img as string);
				}
			}
		}
	}
	// Deduplicate
	const uniqueAttachmentIds = [...new Set(attachmentIds)];

	// --- 1a. Form provenance snapshot (only when filed through a form) ---
	let formSnapshot: Record<string, unknown> = {};
	if (formRecord) {
		formSnapshot = {
			form_definition_id: new ObjectId(form_definition_id as string),
			form_title: formRecord.name,
			...(formRecord.icon ? { form_icon: formRecord.icon } : {}),
			form_version: form_version ?? formRecord.version,
		};
	}

	// --- 1b. Auto-generate serial + report_id when not provided ---
	const doc: Record<string, any> = {
		...restOfDoc,
		...(form_answers !== undefined ? { form_answers } : {}),
		...formSnapshot,
	};
	// insertOne does not apply `defaulted` defaults — set incident_type explicitly.
	doc.incident_type = incidentType;
	if (client_report_uuid) doc.client_report_uuid = client_report_uuid;
	if (doc.serial === undefined) {
		const [maxDoc] = await accident
			.aggregation({
				pipeline: [{ $sort: { serial: -1 } }, { $limit: 1 }],
				projection: { serial: 1 },
			})
			.toArray();
		doc.serial = ((maxDoc?.serial as number) ?? 0) + 1;
	}
	if (!doc.report_id) {
		const year = new Date().getFullYear();
		const prefix = incidentType === "road_breakdown" ? "BRK"
			: incidentType === "road_obstacle" ? "OBS"
			: incidentType === "other" ? "OTH"
			: "REP";
		doc.report_id = `${prefix}-${year}-${String(doc.serial).padStart(6, "0")}`;
	}
	// --- 1c. The arrival *is* the sync ---------------------------------------
	// A report carrying a `client_report_uuid` was filed by the app, and this
	// request is its arrival: the document cannot exist on the server before it
	// arrives, so a record that exists has — by definition — synced. Recording it
	// as `queued` here would state a fact about the *device's* local queue on a
	// document only the server owns, and `queued` is exactly the state the review
	// gate refuses (`oversight/reviewTransition.ts`), so every app report would be
	// born unreviewable with nothing able to promote it: a Patrol may only write
	// `draft|queued`, and the console has no sync action at all.
	//
	// `synced_at` is stamped here, once, because this is the only moment the server
	// observes the arrival — which is what the per-officer "median sync time"
	// measures (`oversight/stats.ts`: `synced_at - reported_at`). A row typed in at
	// the control centre carries no uuid and so never claims an arrival it did not
	// observe.
	if (client_report_uuid) {
		doc.sync_status = "synced";
		doc.synced_at = new Date();
	}
	if (client_report_uuid && doc.review_status === undefined) {
		doc.review_status = "submitted";
	}

	// --- 1d. Server-owned timestamps and occurrence-instant normalization ------
	// `insertOne` bypasses model defaults, so a row inserted here carries no
	// `createdAt`/`updatedAt` unless stamped explicitly. `reported_at` is the
	// filing instant: the app stamps it when the officer submits (and keeps it
	// across retries/corrections), while an older client that omits it falls back
	// to the arrival instant so the console's "زمان ارسال" column is never empty.
	const now = new Date();
	if (!doc.createdAt) doc.createdAt = now;
	if (!doc.updatedAt) doc.updatedAt = now;
	if (!doc.reported_at) doc.reported_at = now;

	// `date_of_accident` must be a real instant, not a bare calendar day. A
	// date-only answer (`YYYY-MM-DD`) or a naive `YYYY-MM-DDTHH:mm` from an older
	// build would otherwise be coerced to UTC midnight — 03:30 Tehran on the
	// wrong side of the day boundary. Combine the date with `time_of_accident` in
	// Tehran wall time so the stored instant is the moment the officer meant.
	const rawOccurrence = doc.date_of_accident;
	const occurrenceTime = accidentTimeAnswer(doc);
	if (typeof rawOccurrence === "string" && rawOccurrence.trim()) {
		const text = rawOccurrence.trim();
		const dateOnly = DATE_ONLY_PATTERN.exec(text);
		const localDateTime = dateOnly ? null : LOCAL_DATE_TIME_PATTERN.exec(text);
		if (dateOnly) {
			const [, year, month, day] = dateOnly;
			const clock = parseClockTime(occurrenceTime);
			doc.date_of_accident = new Date(
				Date.UTC(
					Number(year),
					Number(month) - 1,
					Number(day),
					clock?.hours ?? 0,
					clock?.minutes ?? 0,
				) - TEHRAN_OFFSET_MS,
			);
		} else if (localDateTime) {
			const [, year, month, day, hours, minutes] = localDateTime;
			doc.date_of_accident = new Date(
				Date.UTC(
					Number(year),
					Number(month) - 1,
					Number(day),
					Number(hours),
					Number(minutes),
				) - TEHRAN_OFFSET_MS,
			);
		} else {
			const parsed = new Date(text);
			if (Number.isFinite(parsed.getTime())) {
				doc.date_of_accident = combineTehranDateTime(parsed, occurrenceTime) ??
					parsed;
			}
		}
	} else if (rawOccurrence instanceof Date) {
		const combined = combineTehranDateTime(rawOccurrence, occurrenceTime);
		if (combined) doc.date_of_accident = combined;
	}

	// --- 2. Build the `relations` object for Lesan ---
	const relations: TInsertRelations<typeof accident_relations> = {};

	// Handle Mobile Patrol Single Relations
	if (officerId) {
		relations.officer = {
			_ids: new ObjectId(officerId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (patrolUnitId) {
		relations.patrol_unit = {
			_ids: new ObjectId(patrolUnitId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (vehicleId) {
		relations.vehicle = {
			_ids: new ObjectId(vehicleId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (laneId) {
		relations.lane = {
			_ids: new ObjectId(laneId as string),
		};
	}
	if (policeStationId) {
		relations.police_station = {
			_ids: new ObjectId(policeStationId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (croquisTypeId) {
		relations.croquis_type = {
			_ids: new ObjectId(croquisTypeId as string),
			relatedRelations: { accidents: true },
		};
	}

	// Handle Single Relations
	if (provinceId) {
		relations.province = {
			_ids: new ObjectId(provinceId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (cityId) {
		relations.city = {
			_ids: new ObjectId(cityId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (roadId) {
		relations.road = {
			_ids: new ObjectId(roadId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (trafficZoneId) {
		relations.traffic_zone = {
			_ids: new ObjectId(trafficZoneId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (cityZoneId) {
		relations.city_zone = {
			_ids: new ObjectId(cityZoneId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (typeId) {
		relations.type = {
			_ids: new ObjectId(typeId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (positionId) {
		relations.position = {
			_ids: new ObjectId(positionId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (rulingTypeId) {
		relations.ruling_type = {
			_ids: new ObjectId(rulingTypeId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (lightStatusId) {
		relations.light_status = {
			_ids: new ObjectId(lightStatusId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (collisionTypeId) {
		relations.collision_type = {
			_ids: new ObjectId(collisionTypeId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (incidentSeverityId) {
		relations.incident_severity = {
			_ids: new ObjectId(incidentSeverityId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (roadSituationId) {
		relations.road_situation = {
			_ids: new ObjectId(roadSituationId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (roadRepairTypeId) {
		relations.road_repair_type = {
			_ids: new ObjectId(roadRepairTypeId as string),
			relatedRelations: { accidents: true },
		};
	}
	if (shoulderStatusId) {
		relations.shoulder_status = {
			_ids: new ObjectId(shoulderStatusId as string),
			relatedRelations: { accidents: true },
		};
	}

	// Handle Multiple Relations
	if (areaUsagesIds) {
		relations.area_usages = {
			_ids: areaUsagesIds.map((id: string) => new ObjectId(id)),
			relatedRelations: { accidents: true },
		};
	}
	if (airStatusesIds) {
		relations.air_statuses = {
			_ids: airStatusesIds.map((id: string) => new ObjectId(id)),
			relatedRelations: { accidents: true },
		};
	}
	if (roadDefectsIds) {
		relations.road_defects = {
			_ids: roadDefectsIds.map((id: string) => new ObjectId(id)),
			relatedRelations: { accidents: true },
		};
	}
	if (humanReasonsIds) {
		relations.human_reasons = {
			_ids: humanReasonsIds.map((id: string) => new ObjectId(id)),
			relatedRelations: { accidents: true },
		};
	}
	if (vehicleReasonsIds) {
		relations.vehicle_reasons = {
			_ids: vehicleReasonsIds.map((id: string) => new ObjectId(id)),
			relatedRelations: { accidents: true },
		};
	}
	if (equipmentDamagesIds) {
		relations.equipment_damages = {
			_ids: equipmentDamagesIds.map((id: string) => new ObjectId(id)),
			relatedRelations: { accidents: true },
		};
	}
	if (roadSurfaceConditionsIds) {
		relations.road_surface_conditions = {
			_ids: roadSurfaceConditionsIds.map((id: string) =>
				new ObjectId(id)
			),
			relatedRelations: { accidents: true },
		};
	}
	if (attachmentsIds) {
		relations.attachments = {
			_ids: attachmentsIds.map((id: string) => new ObjectId(id)),
		}; // No reverse relation
	}

	// Add extracted attachment IDs from image fields
	if (uniqueAttachmentIds.length > 0) {
		const existingIds =
			(relations.attachments?._ids as ObjectId[] | undefined)?.map((
				id: ObjectId,
			) => id.toString()) || [];
		const allIds = [...new Set([...existingIds, ...uniqueAttachmentIds])];
		relations.attachments = {
			_ids: allIds.map((id: string) => new ObjectId(id)),
		};
	}

	// --- 3. Provenance and geography -------------------------------------------
	const roadRelation = relations.road as { _ids?: ObjectId } | undefined;
	const provinceRelation = relations.province as
		| { _ids?: ObjectId }
		| undefined;
	const cityRelation = relations.city as { _ids?: ObjectId } | undefined;
	const filingOrgId = doc.submitted_from
		? await resolveFilingOrgId(
			user as unknown as Parameters<typeof resolveFilingOrgId>[0],
			roadRelation?._ids?.toString() ?? null,
		)
		: null;
	const geo = await resolveReportGeography({
		roadId: roadRelation?._ids?.toString() ?? null,
		organizationId: filingOrgId?.toString() ?? null,
		provinceId: provinceRelation?._ids?.toString() ?? null,
		cityId: cityRelation?._ids?.toString() ?? null,
	});
	const targetOrgId = filingOrgId?.toString() ??
		(user.level === "Patrol" ? null : geo.organizationId);
	if (targetOrgId && !relations.organization) {
		relations.organization = {
			_ids: new ObjectId(targetOrgId),
			relatedRelations: {},
		};
	}
	if (geo.roadId && !relations.road) {
		relations.road = {
			_ids: new ObjectId(geo.roadId),
			relatedRelations: { accidents: true },
		};
	}
	if (geo.provinceId && !relations.province) {
		relations.province = {
			_ids: new ObjectId(geo.provinceId),
			relatedRelations: { accidents: true },
		};
	}
	if (geo.cityId && !relations.city) {
		relations.city = {
			_ids: new ObjectId(geo.cityId),
			relatedRelations: { accidents: true },
		};
	}

	// --- 3a. Resolve the city zone from the location when not supplied ---------
	if (!relations.city_zone && doc.location) {
		const resolvedZoneId = await findCityZoneForPoint(
			doc.location as PointGeometry,
			geo.cityId ?? cityId as string | undefined,
		);
		if (resolvedZoneId) {
			relations.city_zone = {
				_ids: resolvedZoneId,
				relatedRelations: { accidents: true },
			};
		}
	}

	// --- 4. Insert the Document with its Relations ---
	return await accident.insertOne({
		doc,
		relations,
		projection: get,
	});
};
