import { type FormDefinition, roadDamageFormDefinition } from "@forms";
import { type ObjectId } from "@deps";
import { FORM_SCHEMA_VERSION } from "@model";
import { form_definition, getAtcsWithServices } from "../../../mod.ts";
import { getEffectiveKeysForOrg } from "../../app_modules/moduleConfig.ts";
import { collectReferenceModels } from "../../form_definition/helpers.ts";
import { fail } from "./org.ts";
import { ahrAccidentSeedForm, equipmentDamageSeedForm } from "./ahr-forms.ts";

/**
 * فرم‌های دموی سازمان آزادراه اهواز – بندر امام.
 *
 * این فایل **فقط تعریف فرم‌ها** است: هیچ کد پایگاه‌داده یا فعال‌سازی‌ای اینجا
 * نیست. فعال‌سازی در `seedDemoOrganization.fn.ts` و از راه خودِ اکشن
 * واقعی `form_definition.activate` انجام می‌شود — چون `activate` تنها جایی است
 * که معنای یک تعریف بررسی می‌شود، و فرمی که از فعال‌سازی واقعی جان سالم به در
 * برده، فرمی است که واقعاً می‌تواند ثبت شود.
 */

/** مشخصات هر فرم: چیزی که روی خود سند `form_definition` می‌نشیند. */
export type SeedForm = {
	name: string;
	description: string;
	icon: string;
	form_kind: "accident" | "incident_report";
	definition: FormDefinition;
};

/** هر سه فرم گزارش رخداد با این نسخهٔ اسکیما ساخته می‌شوند. */
const schemaVersion = FORM_SCHEMA_VERSION;

// ---------------------------------------------------------------------------
// ۱) فرم تصادف — گزینه‌های برگرفته از مدل‌های داده
// ---------------------------------------------------------------------------

export { ahrAccidentSeedForm, equipmentDamageSeedForm } from "./ahr-forms.ts";

// ---------------------------------------------------------------------------
// ۲) خرابی سطح راه
// ---------------------------------------------------------------------------

/**
 * خرابی سطح راه دمو = همان تعریف مستقل ثبت خرابی تجهیزات راه.
 *
 * تعریف در `@forms` (موتور فرم مشترک) نگهداری می‌شود تا برنامهٔ موبایل، پیش‌نمایش
 * وب و اعتبارسنجی سرور یک artefact واحد داشته باشند. فقط مشخصات سند
 * `form_definition` اینجا می‌ماند.
 */
export const roadDamageSeedForm = (): SeedForm => ({
	name: "خرابی سطح راه",
	description:
		"ثبت نقص سطح راه آسفالت، لبه، شانه و روکش، همراه با شدت و اقدام موقت.",
	icon: "roadHorizon",
	form_kind: "incident_report",
	definition: roadDamageFormDefinition,
});

// ---------------------------------------------------------------------------
// ۳) مانع در سطح راه
// ---------------------------------------------------------------------------

/**
 * مانع در سطح راه.
 *
 * مکانیزم‌هایی که فرم QA ندارد: گزینهٔ `reference`، فیلد `computed` با
 * `valueFrom` (فرم QA هیچ فیلد محاسبه‌شده‌ای ندارد)، و اتصال به
 * `incident_report.position`.
 */
export const roadObstructionSeedForm = (): SeedForm => ({
	name: "مانع در سطح راه",
	description:
		"ثبت مانع در سطح راه — خودروی متوقف، بار افتاده، حیوان یا هر مانع دیگر.",
	icon: "barricade",
	form_kind: "incident_report",
	definition: {
		schemaVersion,
		name: "مانع در سطح راه",
		pages: [
			{
				key: "obstruction",
				title: "شناسایی مانع",
				icon: "barricade",
				order: 1,
				sections: [
					{
						key: "where",
						title: "محل و وضعیت مانع",
						order: 1,
						nodes: [
							{
								kind: "field",
								key: "obstruction_position",
								type: "reference",
								label: "محل وقوع",
								order: 1,
								options: {
									kind: "reference",
									model: "position",
								},
								binding: { kind: "relation", path: "position" },
							},
							{
								kind: "field",
								key: "road_kilometer",
								type: "number",
								label: "کیلومتر",
								order: 2,
								binding: { kind: "pure", path: "kilometer" },
							},
							{
								kind: "field",
								key: "road_meter",
								type: "number",
								label: "متر",
								order: 3,
								binding: { kind: "pure", path: "meter" },
							},
							{
								kind: "field",
								key: "obstruction_hours",
								type: "number",
								label: "مدت انسداد (ساعت)",
								order: 4,
								// عملوندِ `hazard_summary` است و رندرکنندهٔ `computed` دوتایی
								// است («بله»/«خیر»)، پس عملوندش نباید اختیاری باشد: در موتور
								// تنها راه اجباری‌بودن همین `requiredWhen` است، و قاعدهٔ
								// `gt 0` روی مقدارِ تعریف‌نشده `false` می‌شود — یعنی مأموری که
								// اصلاً جوابی نداده بود «خیر» می‌دید، و فرم داشتنِ انسداد را
								// نفی می‌کرد. با اجباری‌بودن، «بله»/«خیر» جوابِ همان پرسشی است
								// که مأمور دارد به آن جواب می‌دهد.
								requiredWhen: { op: "always" },
								validation: {
									min: 0,
									max: 72,
									message:
										"مدت انسداد باید عددی بین ۰ تا ۷۲ ساعت باشد.",
								},
							},
						],
					},
					{
						key: "hazard",
						title: "خطر و تجهیزات",
						order: 2,
						nodes: [
							{
								kind: "field",
								key: "is_hazard",
								type: "boolean",
								label: "خطر فوری برای تردد دارد؟",
								order: 1,
								binding: { kind: "pure", path: "is_hazard" },
							},
							{
								kind: "field",
								key: "hazard_summary",
								type: "computed",
								// تنها renderer موتور برای `computed` نتیجهٔ قاعده را
								// «بله»/«خیر» می‌نویسد، پس برچسب باید همان پرسشی باشد
								// که بله/خیر جوابش است. قاعده `gt 0` است، نه «بیش از یک
								// ساعت» — یعنی «آیا انسدادی رخ داده است؟».
								label: "آیا انسداد رخ داده است؟",
								order: 2,
								valueFrom: {
									op: "gt",
									path: "obstruction_hours",
									value: 0,
								},
							},
							{
								kind: "field",
								key: "hazard_note",
								type: "textarea",
								label: "اقدام فوری انجام‌شده",
								order: 3,
								visibleWhen: {
									op: "eq",
									path: "is_hazard",
									value: true,
								},
								requiredWhen: {
									op: "eq",
									path: "is_hazard",
									value: true,
								},
							},
							{
								kind: "field",
								key: "equipment_damages",
								type: "multi_select",
								label: "تجهیزات آسیب‌دیده",
								order: 4,
								options: {
									kind: "reference",
									model: "equipment_damage",
								},
								binding: {
									kind: "relation",
									path: "equipment_damages",
									multi: true,
								},
							},
						],
					},
				],
			},
			{
				key: "handling",
				title: "اقدام انجام‌شده",
				icon: "signpost",
				order: 2,
				sections: [
					{
						key: "action",
						title: "اقدام",
						order: 1,
						nodes: [
							{
								kind: "field",
								key: "handling_action",
								type: "textarea",
								label: "شرح اقدام تا رفع مانع",
								order: 1,
								binding: {
									kind: "pure",
									path: "temporary_action",
								},
							},
							{
								kind: "field",
								key: "resolved",
								type: "boolean",
								label: "مانع در همان شیفت رفع شد؟",
								order: 2,
							},
							{
								kind: "field",
								key: "resolved_at",
								type: "datetime",
								label: "زمان رفع مانع",
								order: 3,
								visibleWhen: {
									op: "eq",
									path: "resolved",
									value: true,
								},
								requiredWhen: {
									op: "eq",
									path: "resolved",
									value: true,
								},
							},
						],
					},
				],
			},
		],
	},
});

// ---------------------------------------------------------------------------
// ۴) خرابی روشنایی
// ---------------------------------------------------------------------------

/**
 * خرابی روشنایی.
 *
 * مکانیزم‌هایی که فرم QA ندارد: گزینهٔ `reference` و اتصال تک‌انتخابی به
 * `incident_report.light_status` و `incident_report.road_situation`.
 */
export const lightingFailureSeedForm = (): SeedForm => ({
	name: "خرابی روشنایی",
	description: "ثبت خرابی چراغ‌های روشنایی آزادراه همراه با وضعیت دید.",
	icon: "lightbulb",
	form_kind: "incident_report",
	definition: {
		schemaVersion,
		name: "خرابی روشنایی",
		pages: [
			{
				key: "lighting",
				title: "روشنایی و شرایط محیطی",
				icon: "lightbulb",
				order: 1,
				sections: [
					{
						key: "status",
						title: "وضعیت روشنایی",
						order: 1,
						nodes: [
							{
								kind: "field",
								key: "light_status",
								type: "reference",
								label: "وضعیت روشنایی در محل",
								order: 1,
								options: {
									kind: "reference",
									model: "light_status",
								},
								binding: {
									kind: "relation",
									path: "light_status",
								},
							},
							{
								kind: "field",
								key: "road_situation",
								type: "reference",
								label: "وضعیت جاده",
								order: 2,
								options: {
									kind: "reference",
									model: "road_situation",
								},
								binding: {
									kind: "relation",
									path: "road_situation",
								},
							},
						],
					},
					{
						key: "lamps",
						title: "چراغ‌های خراب",
						order: 2,
						nodes: [
							{
								kind: "field",
								key: "lamp_count",
								type: "number",
								label: "تعداد چراغ‌های خراب",
								order: 1,
								validation: {
									min: 0,
									max: 200,
									message:
										"تعداد چراغ باید عددی بین ۰ تا ۲۰۰ باشد.",
								},
							},
							{
								kind: "field",
								key: "pole_id",
								type: "text",
								label: "شماره پایه چراغ",
								order: 2,
								optionalHint: "اگر چراغ روی پایه شماره‌دار است.",
							},
							{
								kind: "field",
								key: "repair_crew_needed",
								type: "boolean",
								label: "نیاز به اعزام اکیپ روشنایی هست؟",
								order: 3,
								requiredWhen: {
									op: "gt",
									path: "lamp_count",
									value: 0,
								},
							},
							{
								kind: "field",
								key: "crew_note",
								type: "text",
								label: "توضیح اعزام اکیپ",
								order: 4,
								visibleWhen: {
									op: "eq",
									path: "repair_crew_needed",
									value: true,
								},
							},
						],
					},
				],
			},
		],
	},
});

// ---------------------------------------------------------------------------
// مجموعه
// ---------------------------------------------------------------------------

/**
 * هر چهار فرم، **به این ترتیب**.
 *
 * فرم تصادف اول است چون تنها فرم فعال تصادفِ سازمان است: هم `activate` فرم‌های
 * فعال تصادف دیگر همان سازمان را بایگانی می‌کند، هم یک ایندکس یکتای جزئی روی
 * `{organization._id}` با شرط `{status:"active", form_kind:"accident"}` این را در
 * سطح پایگاه‌داده تضمین می‌کند. فعال‌کردن آن اول یعنی چیز مهمی غافلگیرانه
 * بایگانی نمی‌شود.
 *
 * سه فرم گزارش رخداد محدودیت یکتایی ندارند، ولی همین ترتیب خوانده‌شدنی‌تر است.
 */
export const demoSeedForms = (): SeedForm[] => [
	ahrAccidentSeedForm(),
	roadDamageSeedForm(),
	roadObstructionSeedForm(),
	lightingFailureSeedForm(),
	equipmentDamageSeedForm(),
];

// ---------------------------------------------------------------------------
// فعال‌سازی
// ---------------------------------------------------------------------------

/**
 * مدل‌های مرجعی که فرم‌های دمو نام می‌برند — **مشتق‌شده، نه فهرست دستی**.
 *
 * `activate` پیش از هر چیز `checkReferenceModels` را صدا می‌زند و اگر مدلی
 * **هیچ رکوردی** نداشته باشد، فعال‌سازی را رد می‌کند
 * («مدل «…» هیچ رکوردی ندارد؛ گزینه‌ای برای نمایش وجود ندارد.»). پس باید پیش از
 * ساختن حتی یک draft بدانیم کدام مدل‌ها باید پر شده باشند.
 *
 * این فهرست عمداً از `collectReferenceModels` — همان تابعی که خودِ
 * `checkReferenceModels` استفاده می‌کند — مشتق می‌شود، نه اینکه دستی نوشته شود.
 * یک فهرست دستی با افزودن یک مدل مرجعِ پنجم به یکی از فرم‌ها، بی‌صدا از پوشش
 * خارج می‌شد و دقیقاً همان نیمه‌کاره‌شدنی را برمی‌گرداند که این بررسی برای
 * جلوگیری از آن است. یک منبع یعنی این دو نمی‌توانند اختلاف پیدا کنند.
 *
 * تنها `user.seedShared` این مدل‌ها را پر می‌کند و آن هم فقط با سطح
 * Manager/Ghost — پس ترتیب `seedShared` **قبل از** این اکشن اجباری است.
 *
 * توجه: فرم تصادف QA صفر گزینهٔ مرجع دارد، پس عملاً این فهرست فقط برای سه فرم
 * گزارش رخداد معنا دارد — و دقیقاً همان‌هایی است که `seedShared` پر می‌کند.
 */
export const demoReferenceModels = (): string[] =>
	[
		...new Set(
			demoSeedForms().flatMap((form) =>
				collectReferenceModels(form.definition)
			),
		),
	].sort();

/**
 * همان گاردی که `helpers.ts` روی یک «مدل» می‌گذارد، تا یک اکسپورت غیرمدل به
 * جای `TypeError` همان پیام فارسی را بگیرد. (`isModelLike` آنجا private است؛
 * اینجا عمداً کپیِ کوچک و همتاست تا آن فایل دست‌نخورده بماند.)
 */
const isModelLike = (candidate: unknown): candidate is {
	countDocument: (q: unknown) => Promise<number>;
} => typeof candidate === "object" && candidate !== null &&
	typeof (candidate as { countDocument?: unknown }).countDocument ===
		"function" &&
	typeof (candidate as { find?: unknown }).find === "function";

/**
 * همهٔ مدل‌های مرجعِ لازم باید رکورد داشته باشند، وگرنه `activate` رد می‌کند.
 */
export const assertDemoReferenceModelsSeeded = async (
	models: Record<string, unknown>,
): Promise<void> => {
	const empty: string[] = [];
	for (const name of demoReferenceModels()) {
		const target = models[name];
		if (
			!isModelLike(target) ||
			await target.countDocument({ filter: {} }) === 0
		) {
			empty.push(name);
		}
	}
	if (empty.length === 0) return;
	return fail(
		`فرم‌های دمو به مدل‌های مرجعی نیاز دارند که هیچ رکوردی ندارند: ${
			empty.join("، ")
		}. ابتدا اکشن user.seedShared را اجرا کنید و بعد دوباره تلاش کنید.`,
	);
};

/**
 * سازمان باید بتواند فرم را واقعاً فعال کند، پیش از آنکه چیزی ساخته شود.
 *
 * `form_definition.*` گیت‌شده است: غیرفعال بودن یعنی
 * «این ماژول برای این نصب فعال نیست» یا «این ماژول برای این سازمان فعال نیست».
 * به‌جای ساختن چهار draft و بعداً خوردن به دیوار، همان اول بررسی می‌کنیم و پیام
 * فارسیِ دقیق می‌دهیم.
 *
 * **ماژول را روشن نمی‌کنیم.** `organization.module_flags` را فقط Ghost از راه
 * `organization.setModules` می‌نویسد؛ یک seeder با سطح Manager که خودش
 * مجوزدهی کند دارد مجوز پخش می‌کند. سازمانی که `module_flags` ندارد از نصب
 * ارث می‌برد و به‌طور پیش‌فرض روشن است، پس حالت معمول همین‌جاست و این خطا
 * فقط برای اپراتوری است که نصب خودش را محدود کرده.
 */
export const assertDemoFormsModuleOpen = async (
	organizationId: ObjectId,
): Promise<void> => {
	const effective = await getEffectiveKeysForOrg(organizationId.toString());
	if (effective.includes("forms")) return;
	return fail(
		`ماژول «forms» برای سازمان این دمو فعال نیست، پس فرم‌هایش قابل فعال‌سازی نیستند. ماژول را با اکشن organization.setModules (سطح Ghost) فعال کنید و بعد دوباره تلاش کنید.`,
	);
};

/** نتیجهٔ فعال‌سازی هر فرم، همان‌طور که در پاسخ اکشن برمی‌گردد. */
export type SeededForm = {
	_id: string;
	name: string;
	form_kind: string;
	icon: string;
	status: string;
	version: number;
	/** آیا در همین اجرا فعال شد، یا از قبل فعال بود و دست نخورد؟ */
	activated: boolean;
	/** آیا در همین اجرا تعریف تازه جای تعریف قدیمی را گرفت؟ */
	upgraded: boolean;
	/** تعریف موجود با تعریف کد فرق دارد ولی upgradeForms روشن نبود. */
	drift: boolean;
};

type FormRow = {
	_id: ObjectId;
	status?: string;
	version?: number;
	icon?: string;
	definition?: FormDefinition;
	createdAt?: Date;
};

const canonical = (value: unknown): string => {
	if (Array.isArray(value)) {
		return `[${value.map(canonical).join(",")}]`;
	}
	if (value && typeof value === "object") {
		const record = value as Record<string, unknown>;
		return `{${
			Object.keys(record).sort().map((key) =>
				`${JSON.stringify(key)}:${canonical(record[key])}`
			).join(",")
		}}`;
	}
	return value === undefined ? "undefined" : JSON.stringify(value);
};

const sortRows = (rows: FormRow[]): FormRow[] =>
	[...rows].sort((left, right) => {
		const leftActive = left.status === "active" ? 0 : 1;
		const rightActive = right.status === "active" ? 0 : 1;
		if (leftActive !== rightActive) return leftActive - rightActive;
		const leftTime = left.createdAt?.getTime?.() ?? 0;
		const rightTime = right.createdAt?.getTime?.() ?? 0;
		if (leftTime !== rightTime) return rightTime - leftTime;
		return right._id.toString().localeCompare(left._id.toString());
	});

/**
 * فرم‌ها را برای یک سازمان می‌سازد و از راه **اکشن واقعی** `activate` فعال
 * می‌کند.
 *
 * چرا `activateFn` را مستقیم صدا نمی‌زنیم؟ چون `applyModuleGates` هر `fn` اکشنِ
 * گیت‌شده را در `functionsSetup` می‌پیچد؛ اگر مستقیم صدا بزنیم، seed دقیقاً
 * جایی موفق می‌شود که خودِ اپلیکیشن شکست می‌خورد — همان شکست خاموشی که نباید
 * اتفاق بیفتد. اکشن ثبت‌شده را از `getAtcsWithServices()` می‌گیریم و همان
 * `preAct` + `fn` را اجرا می‌کنیم که در ریکوئست واقعی اجرا می‌شود.
 *
 * ### نکتهٔ غیرتراکنشی — این را جدی بگیرید
 *
 * `activate` اول فرم فعال قبلیِ هم‌نوع را **بایگانی** می‌کند و بعد فرم تازه را
 * **فعال** می‌کند، آن هم بدون تراکنش. اگر بین این دو قدم برنامه بیفتد، سازمان
 * هیچ فرم فعال تصادفی ندارد و `getForPatrol` هم چیزی برای نمایش نمی‌دهد.
 * برای یک seed قابل قبول است (اجرای دوباره همین مشکل را خودش درست می‌کند)،
 * ولی این ریسک پنهان نیست و اینجاست تا بعداً کسی غافلگیر نشود.
 *
 * ### اجرای دوباره
 *
 * کلید یکتایی، سه‌تاییِ `(organization, form_kind, name)` است — همان چیزی که
 * `getForPatrol` و سازندهٔ فرم بر اساسش فهرست می‌گیرند.
 * - از قبل `active` است → **دست نمی‌زنیم**؛ `activate` با «فرم از قبل فعال
 *   است» رد می‌کند و اجرای دوباره می‌شکست.
 * - `draft` یا `archived` است → فعالش می‌کنیم. این همان مسیرِ «بازگردانی»
 *   است و باعث می‌شود اجرای دوباره بعد از فعال‌شدن یک فرم تصادف دیگر هم به
 *   حالت اول برگردد.
 * - تعریف موجود **هرگز بازنویسی نمی‌شود**: یک اپراتور ممکن است در سازندهٔ فرم
 *   آن را ویرایش کرده باشد و برگرداندنِ کارِ او از یک seed دمو بدتر از فرم
 *   کهنه است. فقط آنچه نیست ساخته می‌شود.
 */
export const activateDemoForms = async (args: {
	organizationId: ObjectId;
	registrer: ObjectId;
	models: Record<string, unknown>;
	upgradeForms?: boolean;
}): Promise<SeededForm[]> => {
	await assertDemoFormsModuleOpen(args.organizationId);
	await assertDemoReferenceModelsSeeded(args.models);

	const acts = getAtcsWithServices().main;
	const activateAct = acts.form_definition?.activate;
	const archiveAct = acts.form_definition?.archive;
	if (!activateAct) {
		return fail("اکشن form_definition.activate ثبت نشده است.");
	}

	const seeded: SeededForm[] = [];

	for (const pre of activateAct.preAct ?? []) await pre();
	for (const pre of archiveAct?.preAct ?? []) await pre();

	const loadRows = async (form: SeedForm) =>
		sortRows(
			await form_definition.find({
				filters: {
					"organization._id": args.organizationId,
					form_kind: form.form_kind,
					name: form.name,
				},
				projection: {
					_id: 1,
					status: 1,
					version: 1,
					icon: 1,
					definition: 1,
					createdAt: 1,
				},
			}).toArray() as unknown as FormRow[],
		);

	const createDraft = async (form: SeedForm): Promise<FormRow> => {
		const created = await form_definition.insertOne({
			doc: {
				name: form.name,
				description: form.description,
				icon: form.icon,
				form_kind: form.form_kind,
				status: "draft",
				version: 1,
				schema_version: form.definition.schemaVersion,
				definition: form.definition,
				createdAt: new Date(),
				updatedAt: new Date(),
			},
			relations: {
				organization: {
					_ids: args.organizationId,
					relatedRelations: { form_definitions: true },
				},
				registrer: { _ids: args.registrer },
			},
			projection: { _id: 1, status: 1, version: 1, icon: 1 },
		});
		return {
			_id: created!._id as ObjectId,
			status: "draft",
			version: 1,
			icon: form.icon,
		};
	};

	const activate = async (rowId: ObjectId) => {
		await activateAct.fn({
			service: "main",
			model: "form_definition",
			act: "activate",
			details: { set: { _id: rowId.toString() }, get: {} },
		});
	};

	const archive = async (rowId: ObjectId) => {
		if (!archiveAct) {
			return fail("اکشن form_definition.archive ثبت نشده است.");
		}
		await archiveAct.fn({
			service: "main",
			model: "form_definition",
			act: "archive",
			details: { set: { _id: rowId.toString() }, get: {} },
		});
	};

	const readAfter = async (rowId: ObjectId) =>
		await form_definition.findOne({
			filters: { _id: rowId },
			projection: { _id: 1, status: 1, version: 1, icon: 1 },
		}) as unknown as FormRow | null;

	const summarize = async (
		form: SeedForm,
		rowId: ObjectId,
		flags: { activated: boolean; upgraded: boolean; drift: boolean },
	): Promise<SeededForm> => {
		const after = await readAfter(rowId);
		if (!after) return fail(`فرم «${form.name}» پس از فعال‌سازی یافت نشد.`);
		return {
			_id: after._id.toString(),
			name: form.name,
			form_kind: form.form_kind,
			icon: after.icon ?? form.icon,
			status: after.status ?? "نامشخص",
			version: after.version ?? 1,
			...flags,
		};
	};

	for (const form of demoSeedForms()) {
		const rows = await loadRows(form);
		const codeSignature = canonical(form.definition);
		const matches = (row: FormRow) =>
			canonical(row.definition) === codeSignature;

		if (rows.length === 0) {
			const draft = await createDraft(form);
			await activate(draft._id);
			seeded.push(
				await summarize(form, draft._id, {
					activated: true,
					upgraded: false,
					drift: false,
				}),
			);
			continue;
		}

		const selected = rows[0];
		if (matches(selected)) {
			const alreadyActive = selected.status === "active";
			if (!alreadyActive) await activate(selected._id);
			seeded.push(
				await summarize(form, selected._id, {
					activated: !alreadyActive,
					upgraded: false,
					drift: false,
				}),
			);
			continue;
		}

		if (!args.upgradeForms) {
			seeded.push(
				await summarize(form, selected._id, {
					activated: false,
					upgraded: false,
					drift: true,
				}),
			);
			continue;
		}

		// A draft carrying the new definition from a failed earlier upgrade is
		// reused for activation instead of inserting another copy.
		let candidate = rows.find((row) =>
			row.status !== "active" && row.status !== "archived" &&
			matches(row)
		);

		// Non-active stale definitions (e.g. the malformed draft) are archived
		// directly — the registered archive act refuses non-active rows.
		for (
			const row of rows.filter((row) =>
				row.status !== "active" && row.status !== "archived" &&
				!matches(row)
			)
		) {
			await form_definition.findOneAndUpdate({
				filter: { _id: row._id },
				update: {
					$set: { status: "archived", updatedAt: new Date() },
				},
				projection: { _id: 1 },
			});
		}

		// Active incident forms are retired through the real archive act.
		// An active accident form is archived atomically by the new form's
		// activate call, so it is deliberately left untouched until then.
		if (form.form_kind !== "accident") {
			for (const row of rows.filter((row) => row.status === "active")) {
				await archive(row._id);
			}
		}

		if (!candidate) {
			candidate = await createDraft(form);
		}

		await activate(candidate._id);
		seeded.push(
			await summarize(form, candidate._id, {
				activated: true,
				upgraded: true,
				drift: false,
			}),
		);
	}

	return seeded;
};
