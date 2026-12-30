"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";

import { fetchOversightList } from "@/app/actions/incident_report/getOversightList";
import { ReviewMap, type ReviewMapPoint } from "@/components/patrol/map/ReviewMap";
import type { OversightListFilters, OversightMapPoint } from "@/services/report-sources";
import type { AnalysisFilterValues } from "@/utils/review-analysis";
import { toRequestDate } from "@/utils/review-queue";
import {
  pointLatLng,
  pinColor,
  shapeToGeoJsonPolygon,
  type MapShape,
  type PinTone,
} from "@/utils/review-map-geo";
import {
  MAP_LAYER_SETTINGS_COPY,
  getMapKeys,
  layerAvailability,
  layerStatusMessage,
  setMapKeys,
  type MapKeys,
  type MapLayerId,
  type MapLayerStatusPhase,
} from "@/utils/review-map-layers";
import { getPatrolErrorMessage } from "@/utils/api-response";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { reportDetailHref } from "@/utils/report-routes";

const TONE_LABELS: Record<PinTone, string> = {
  unapproved: "تأییدنشده",
  damage: "تصادف با آسیب",
  crash: "تصادف بدون آسیب",
  defect: "خرابی تجهیزات",
};

const LEGEND_TONES: PinTone[] = ["damage", "crash"];

function toMapPoint(point: OversightMapPoint): ReviewMapPoint | null {
  const latLng = pointLatLng(point.location);
  if (!latLng) return null;
  return {
    id: point._id,
    lat: latLng.lat,
    lng: latLng.lng,
    report_id: point.report_id,
    serial: point.serial,
    group_title: point.group_title,
    type: point.type,
    review_status: point.review_status,
    source: point.source,
    has_facility_damage: point.has_facility_damage,
  };
}

export function AnalysisMapView({
  filters,
  orgId,
  reloadToken,
}: {
  filters: AnalysisFilterValues;
  orgId?: string;
  reloadToken: number;
}) {
  const router = useRouter();
  const [points, setPoints] = useState<ReviewMapPoint[]>([]);
  const [scopeTotal, setScopeTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [internalReload, setInternalReload] = useState(0);

  const [shape, setShape] = useState<MapShape | null>(null);
  const [fitKey, setFitKey] = useState(0);

  const [layer, setLayer] = useState<MapLayerId>("osm");
  const [keys, setKeys] = useState<MapKeys>(() => getMapKeys());
  const [statuses, setStatuses] = useState<
    Partial<Record<MapLayerId, MapLayerStatusPhase>>
  >({});
  const [retryTokens, setRetryTokens] = useState<Record<MapLayerId, number>>({
    osm: 0,
    mapir: 0,
    google: 0,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapirKeyInput, setMapirKeyInput] = useState("");
  const [googleKeyInput, setGoogleKeyInput] = useState("");

  const listFilters = useMemo<OversightListFilters>(() => {
    const reviewStatus = filters.status
      ? [filters.status]
      : (["approved", "completed"] as const);
    const geometry = shapeToGeoJsonPolygon(shape) ?? undefined;
    return {
      organizationId: orgId,
      page: 1,
      limit: 1,
      includeMap: true,
      groupKeys: ["accident"],
      scopeGroupKeys: ["accident"],
      reviewStatus: [...reviewStatus],
      scopeReviewStatus: ["approved", "completed"],
      dateFrom: toRequestDate(filters.dateFrom),
      dateTo: toRequestDate(filters.dateTo),
      sendFrom: toRequestDate(filters.sendFrom),
      sendTo: toRequestDate(filters.sendTo),
      number: filters.number?.trim() || undefined,
      collisionTypes: filters.collision ? [filters.collision] : undefined,
      officerIds: filters.officerId ? [filters.officerId] : undefined,
      travelDirection: filters.travelDirection,
      ...(geometry ? { geometry } : {}),
    };
  }, [filters, orgId, shape]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetchOversightList(listFilters)
      .then((result) => {
        if (cancelled) return;
        const mapped: ReviewMapPoint[] = [];
        for (const point of result.map?.points ?? []) {
          const next = toMapPoint(point);
          if (next) mapped.push(next);
        }
        setPoints(mapped);
        setScopeTotal(result.map?.scopeTotal ?? 0);
        setFitKey((value) => value + 1);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setPoints([]);
        setScopeTotal(0);
        setError(getPatrolErrorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [listFilters, reloadToken, internalReload]);

  const handleLayerStatus = ({
    layer: statusLayer,
    phase,
  }: {
    layer: MapLayerId;
    phase: MapLayerStatusPhase;
  }) => {
    setStatuses((previous) => ({ ...previous, [statusLayer]: phase }));
  };

  const handleLayerChange = (nextLayer: MapLayerId) => {
    if (!layerAvailability(nextLayer, keys).available) return;
    setLayer(nextLayer);
    setStatuses((previous) => ({ ...previous, [nextLayer]: "loading" }));
  };

  const openSettings = () => {
    const current = getMapKeys();
    setMapirKeyInput(current.mapir ?? "");
    setGoogleKeyInput(current.google ?? "");
    setSettingsOpen(true);
  };

  const submitSettings = (event: FormEvent) => {
    event.preventDefault();
    setMapKeys({ mapir: mapirKeyInput, google: googleKeyInput });
    const next = getMapKeys();
    setKeys(next);
    setSettingsOpen(false);
    toast.success(MAP_LAYER_SETTINGS_COPY.appliedToast);
    if (layer !== "osm") {
      if (!layerAvailability(layer, next).available) {
        setLayer("osm");
      } else {
        setRetryTokens((previous) => ({
          ...previous,
          [layer]: (previous[layer] ?? 0) + 1,
        }));
      }
    }
  };

  const currentPhase = statuses[layer] ?? "loading";
  const showRetry = currentPhase === "error" || currentPhase === "partial";
  const selectedCount = shape ? points.length.toLocaleString("fa-IR") : "—";

  return (
    <div className="space-y-6">
      {error ? (
        <div className="bg-danger-soft border border-danger-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-5 h-5 text-danger-fg" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                clipRule="evenodd"
              />
            </svg>
            <h3 className="font-medium text-danger-fg">خطا</h3>
          </div>
          <p className="text-sm text-danger-fg">{error}</p>
          <button
            type="button"
            onClick={() => setInternalReload((value) => value + 1)}
            className="mt-3 rounded-lg bg-surface px-3 py-1.5 text-sm font-medium text-fg hover:bg-surface-hover"
          >
            تلاش دوباره
          </button>
        </div>
      ) : null}

      {/* Map Card — same shell as /maps/accidents */}
      <div className="bg-surface rounded-lg shadow-sm overflow-hidden">
        <div id="map-container" className="h-[700px] relative">
          {loading && (
            <div className="absolute inset-0 z-[1200] flex items-center justify-center bg-surface/60">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
                <p className="mt-2 text-fg-muted">
                  {shape
                    ? "در حال جستجو در منطقه انتخاب شده..."
                    : "در حال بارگیری نقشه..."}
                </p>
              </div>
            </div>
          )}
          <ReviewMap
            points={points}
            shape={shape}
            onShapeChange={setShape}
            fitKey={fitKey}
            drawingEnabled
            layer={layer}
            onLayerChange={handleLayerChange}
            mapKeys={keys}
            retryToken={retryTokens[layer] ?? 0}
            onLayerStatus={handleLayerStatus}
            onOpenSettings={openSettings}
            onOpen={(id) => {
              const point = points.find((item) => item.id === id);
              const source = point?.source ?? "accident";
              router.push(
                reportDetailHref(patrolManagerRoutes.root(), id, source as "accident" | "incident_report"),
              );
            }}
            heightClass="h-full"
            framed={false}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {LEGEND_TONES.map((tone) => (
            <div
              key={tone}
              className="flex items-center gap-1.5 text-xs text-fg-muted"
            >
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: pinColor(tone) }}
              />
              <span>{TONE_LABELS[tone]}</span>
            </div>
          ))}
          <span className="text-xs text-fg-muted">
            {points.length.toLocaleString("fa-IR")} موقعیت روی نقشه
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-fg-muted">
          <span>{layerStatusMessage(layer, currentPhase)}</span>
          {showRetry && (
            <button
              type="button"
              onClick={() => {
                setStatuses((previous) => ({ ...previous, [layer]: "loading" }));
                setRetryTokens((previous) => ({
                  ...previous,
                  [layer]: (previous[layer] ?? 0) + 1,
                }));
              }}
              className="rounded-lg border border-line px-2 py-1 text-xs font-medium text-fg hover:bg-surface-hover"
            >
              تلاش دوباره
            </button>
          )}
        </div>
      </div>

      {/* Summary Stats — same cards as /maps/accidents */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface rounded-lg p-4 shadow-sm">
          <h3 className="font-semibold text-fg mb-2">کل تصادفات</h3>
          <p className="text-2xl font-bold text-brand-fg">
            {scopeTotal.toLocaleString("fa-IR")}
          </p>
          <p className="text-sm text-fg-muted">در پایگاه داده</p>
        </div>

        <div className="bg-surface rounded-lg p-4 shadow-sm">
          <h3 className="font-semibold text-fg mb-2">نمایش داده شده</h3>
          <p className="text-2xl font-bold text-success-fg">
            {points.length.toLocaleString("fa-IR")}
          </p>
          <p className="text-sm text-fg-muted">روی نقشه</p>
        </div>

        <div className="bg-surface rounded-lg p-4 shadow-sm">
          <h3 className="font-semibold text-fg mb-2">در محدوده انتخابی</h3>
          <p className="text-2xl font-bold text-purple-600">{selectedCount}</p>
          <p className="text-sm text-fg-muted">
            {shape ? "در شکل ترسیم‌شده" : "شکلی ترسیم نشده است"}
          </p>
        </div>
      </div>

      {settingsOpen && (
        <div
          className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSettingsOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={MAP_LAYER_SETTINGS_COPY.title}
            className="max-h-[85vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <h3 className="mb-4 text-lg font-bold text-fg">
              {MAP_LAYER_SETTINGS_COPY.title}
            </h3>
            <form onSubmit={submitSettings} className="flex flex-col gap-4">
              <p className="text-xs leading-6 text-fg-muted">
                {MAP_LAYER_SETTINGS_COPY.note}
              </p>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="an-mapir-key" className="text-xs font-medium text-fg">
                  {MAP_LAYER_SETTINGS_COPY.mapirLabel}
                </label>
                <input
                  id="an-mapir-key"
                  type="password"
                  dir="ltr"
                  maxLength={2048}
                  autoComplete="off"
                  value={mapirKeyInput}
                  onChange={(event) => setMapirKeyInput(event.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-sunken px-3 py-2 text-left text-sm text-fg focus:border-line-focus focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="an-google-key" className="text-xs font-medium text-fg">
                  {MAP_LAYER_SETTINGS_COPY.googleLabel}
                </label>
                <input
                  id="an-google-key"
                  type="password"
                  dir="ltr"
                  maxLength={2048}
                  autoComplete="off"
                  disabled
                  value={googleKeyInput}
                  onChange={(event) => setGoogleKeyInput(event.target.value)}
                  className="w-full cursor-not-allowed rounded-xl border border-line bg-surface-sunken px-3 py-2 text-left text-sm text-fg opacity-60 focus:border-line-focus focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-xl border border-line px-3 py-2 text-sm text-fg hover:bg-surface-hover"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-brand px-3 py-2 text-sm font-medium text-on-brand hover:opacity-90"
                >
                  {MAP_LAYER_SETTINGS_COPY.submit}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
