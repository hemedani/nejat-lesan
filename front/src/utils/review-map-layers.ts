export type MapLayerId = "osm" | "mapir" | "google";

export type MapKeys = {
  mapir?: string;
  google?: string;
};

export type MapLayerAvailability = {
  available: boolean;
  reason?: string;
};

export type MapLayerStatusPhase = "loading" | "ready" | "partial" | "error";

export type MapLayerDefinition = {
  id: MapLayerId;
  label: string;
  short: string;
  attribution: string;
};

export type MapLayerSettingsCopy = {
  title: string;
  note: string;
  mapirLabel: string;
  googleLabel: string;
  googleDisabledNote: string;
  googleNeedsAccess: string;
  mapirDocsLabel: string;
  mapirDocsHref: string;
  googleTermsLabel: string;
  googleTermsHref: string;
  googleTerritoriesLabel: string;
  googleTerritoriesHref: string;
  submit: string;
  appliedToast: string;
};

export const GOOGLE_SATELLITE_DEPLOYMENT = { authorized: false };

export const REVIEW_MAP_LAYERS: readonly MapLayerDefinition[] = [
  {
    id: "osm",
    label: "OpenStreetMap (OSM)",
    short: "OSM",
    attribution:
      '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>',
  },
  {
    id: "mapir",
    label: "map.ir",
    short: "map.ir",
    attribution:
      '<a href="https://map.ir/" target="_blank" rel="noopener">© map.ir</a>',
  },
  {
    id: "google",
    label: "Google Earth · ماهواره‌ای",
    short: "تصاویر ماهواره‌ای گوگل",
    attribution: "",
  },
];

export const MAP_LAYER_SETTINGS_COPY: MapLayerSettingsCopy = {
  title: "تنظیمات سرویس‌های نقشه",
  note: "کلیدها در همین نشست استفاده می‌شوند. OSM برای نقشه آنلاین کلید نمی‌خواهد.",
  mapirLabel: "کلید وب map.ir",
  googleLabel: "کلید Google Maps JavaScript API",
  googleDisabledNote:
    "نمای ماهواره‌ای گوگل برای استقرار این پروژه در ایران در دسترس نیست. پیکربندی API برای استقرار دارای مجوز در فایل پیش‌بینی شده است.",
  googleNeedsAccess: "نیازمند دسترسی",
  mapirDocsLabel: "مستندات map.ir",
  mapirDocsHref: "https://help.map.ir/doc/tools/sdks/web_sdk/",
  googleTermsLabel: "شرایط Google Maps",
  googleTermsHref: "https://cloud.google.com/maps-platform/terms",
  googleTerritoriesLabel: "محدودیت‌های جغرافیایی Google",
  googleTerritoriesHref:
    "https://cloud.google.com/maps-platform/terms/maps-prohibited-territories",
  submit: "اعمال کلیدها",
  appliedToast: "تنظیمات نقشه اعمال شد.",
};

const MAPIR_KEY_REQUIRED = "لایه map.ir به کلید دسترسی نیاز دارد.";
const GOOGLE_NEEDS_DEPLOYMENT =
  "نمای ماهواره‌ای گوگل · نیازمند مجوز استقرار و کلید API";
const GOOGLE_KEY_REQUIRED = "کلید Google Maps JavaScript API وارد نشده است.";

const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const MAPIR_TILE_URL =
  "https://map.ir/shiveh/xyz/1.0.0/Shiveh:Shiveh@EPSG:3857@png/{z}/{x}/{y}.png";

const mapKeys: MapKeys = {};

const normalizeKey = (value: string | undefined): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export const setMapKeys = (next: Partial<MapKeys>): void => {
  if (Object.prototype.hasOwnProperty.call(next, "mapir")) {
    const key = normalizeKey(next.mapir);
    if (key) mapKeys.mapir = key;
    else delete mapKeys.mapir;
  }
  if (Object.prototype.hasOwnProperty.call(next, "google")) {
    const key = normalizeKey(next.google);
    if (key) mapKeys.google = key;
    else delete mapKeys.google;
  }
};

export const getMapKeys = (): MapKeys => ({ ...mapKeys });

export const layerAvailability = (
  layer: MapLayerId,
  keys: MapKeys,
): MapLayerAvailability => {
  if (layer === "osm") return { available: true };
  if (layer === "mapir") {
    return normalizeKey(keys.mapir)
      ? { available: true }
      : { available: false, reason: MAPIR_KEY_REQUIRED };
  }
  if (!GOOGLE_SATELLITE_DEPLOYMENT.authorized) {
    return { available: false, reason: GOOGLE_NEEDS_DEPLOYMENT };
  }
  return normalizeKey(keys.google)
    ? { available: true }
    : { available: false, reason: GOOGLE_KEY_REQUIRED };
};

export const tileUrl = (layer: MapLayerId, keys: MapKeys): string | null => {
  if (layer === "osm") return OSM_TILE_URL;
  if (layer === "mapir") {
    const key = normalizeKey(keys.mapir);
    return key ? `${MAPIR_TILE_URL}?x-api-key=${key}` : null;
  }
  return null;
};

const layerShortName = (layer: MapLayerId): string =>
  REVIEW_MAP_LAYERS.find((entry) => entry.id === layer)?.short ?? layer;

export const layerStatusMessage = (
  layer: MapLayerId,
  phase: MapLayerStatusPhase,
): string => {
  if (phase === "loading") return "در حال دریافت نقشه …";
  const short = layerShortName(layer);
  if (phase === "ready") return `${short} فعال است`;
  if (phase === "partial") {
    return `${short} فعال است · بخشی از کاشی‌ها هنوز دریافت نشده‌اند`;
  }
  return `دریافت کاشی‌های ${short} موفق نبود.`;
};
