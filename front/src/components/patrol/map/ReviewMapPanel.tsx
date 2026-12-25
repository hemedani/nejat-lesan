"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { useScrollLock } from "@/hooks/useScrollLock";
import type {
  OversightMapPoint,
  OversightMapResult,
  OversightRow,
} from "@/services/report-sources";
import type { ReviewCenterMode } from "@/utils/review-queue";
import {
  pinColor,
  pinTone,
  pointLatLng,
  type MapShape,
  type PinTone,
} from "@/utils/review-map-geo";
import {
  MAP_LAYER_SETTINGS_COPY,
  layerAvailability,
  layerStatusMessage,
  getMapKeys,
  setMapKeys,
  type MapKeys,
  type MapLayerId,
  type MapLayerStatusPhase,
} from "@/utils/review-map-layers";
import { ReviewMap, type ReviewMapPoint } from "./ReviewMap";

const TONE_LABELS: Record<PinTone, string> = {
  unapproved: "تأییدنشده",
  damage: "تصادف با آسیب",
  crash: "تصادف بدون آسیب",
  defect: "خرابی تجهیزات",
};

const TONE_ORDER: PinTone[] = ["unapproved", "damage", "crash", "defect"];

const pointNumber = (
  point: ReviewMapPoint,
  row?: OversightRow,
): string =>
  point.report_id ??
  row?.report_id ??
  (typeof point.serial === "number"
    ? String(point.serial)
    : typeof row?.serial === "number"
      ? String(row.serial)
      : "گزارش");

const pointType = (point: ReviewMapPoint, row?: OversightRow): string =>
  point.type?.name ?? row?.type?.name ?? point.group_title ?? row?.group_title ?? "تصادف";

type ListDialog = {
  kind: "cluster" | "same-location";
  points: ReviewMapPoint[];
};

type ReviewMapPanelProps = {
  mode: ReviewCenterMode;
  rows: OversightRow[];
  points: OversightMapPoint[];
  map?: OversightMapResult;
  total: number;
  shape: MapShape | null;
  onShapeChange: (shape: MapShape | null) => void;
  selectedId?: string;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
  loading?: boolean;
};

export function ReviewMapPanel({
  mode,
  rows,
  points,
  map: mapResult,
  total,
  shape,
  onShapeChange,
  selectedId,
  onSelect,
  onOpen,
  loading = false,
}: ReviewMapPanelProps) {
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
  const [dialog, setDialog] = useState<ListDialog | null>(null);
  const [fitKey, setFitKey] = useState(0);

  const mapPoints = useMemo<ReviewMapPoint[]>(() => {
    const result: ReviewMapPoint[] = [];
    for (const point of points) {
      const latLng = pointLatLng(point.location);
      if (!latLng) continue;
      result.push({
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
      });
    }
    return result;
  }, [points]);

  const rowsById = useMemo(() => {
    const byId = new Map<string, OversightRow>();
    for (const row of rows) byId.set(row._id, row);
    return byId;
  }, [rows]);

  useEffect(() => {
    setFitKey((value) => value + 1);
  }, [mapPoints]);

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
  const legendTones: PinTone[] =
    mode === "queue"
      ? ["unapproved"]
      : mode === "archive"
        ? TONE_ORDER
        : ["damage", "crash"];
  const selectedCount = shape
    ? mapPoints.length.toLocaleString("fa-IR")
    : "—";

  return (
    <section
      aria-busy={loading}
      className="rounded-2xl border border-line bg-surface p-4 shadow-sm"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-fg">نقشه گزارش‌ها</h3>
          <span className="rounded-full bg-surface-sunken px-2 py-0.5 text-xs text-fg-muted">
            {points.length.toLocaleString("fa-IR")} موقعیت
          </span>
          {loading && (
            <span className="text-xs text-fg-faint">در حال بارگذاری…</span>
          )}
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
              className="rounded-lg border border-line px-2 py-1 text-xs font-medium text-fg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              تلاش دوباره
            </button>
          )}
        </div>
      </div>

      <ReviewMap
        points={mapPoints}
        selectedId={selectedId}
        onSelect={onSelect}
        onOpen={onOpen}
        onClusterOpen={(clusterPoints) =>
          setDialog({ kind: "cluster", points: clusterPoints })
        }
        onSameLocationOpen={(samePoints) =>
          setDialog({ kind: "same-location", points: samePoints })
        }
        shape={shape}
        onShapeChange={onShapeChange}
        fitKey={fitKey}
        drawingEnabled
        layer={layer}
        onLayerChange={handleLayerChange}
        mapKeys={keys}
        retryToken={retryTokens[layer] ?? 0}
        onLayerStatus={handleLayerStatus}
        onOpenSettings={openSettings}
      />

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {legendTones.map((tone) => (
          <div key={tone} className="flex items-center gap-1.5 text-xs text-fg-muted">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: pinColor(tone) }}
            />
            <span>{TONE_LABELS[tone]}</span>
          </div>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface-sunken p-3">
          <p className="text-[11px] text-fg-muted">کل گزارش‌ها</p>
          <p className="mt-1 text-sm font-bold text-fg">
            {(mapResult?.scopeTotal ?? 0).toLocaleString("fa-IR")}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-sunken p-3">
          <p className="text-[11px] text-fg-muted">منطبق با فیلترها</p>
          <p className="mt-1 text-sm font-bold text-fg">
            {total.toLocaleString("fa-IR")}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-sunken p-3">
          <p className="text-[11px] text-fg-muted">در محدوده انتخابی</p>
          <p className="mt-1 text-sm font-bold text-fg">{selectedCount}</p>
        </div>
      </div>

      {dialog && (
        <PortalDialog
          title={
            dialog.kind === "cluster"
              ? "گزارش‌های این محدوده"
              : "گزارش‌های این موقعیت"
          }
          onClose={() => setDialog(null)}
        >
          <ul className="flex flex-col gap-2">
            {dialog.points.map((point) => {
              const row = rowsById.get(point.id);
              return (
                <li key={point.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setDialog(null);
                      onSelect(point.id);
                      onOpen(point.id);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface-sunken px-3 py-2 text-right text-sm text-fg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full"
                        style={{ backgroundColor: pinColor(pinTone(point)) }}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-surface" />
                      </span>
                      <span className="font-medium">{pointNumber(point, row)}</span>
                    </span>
                    <span className="text-xs text-fg-muted">
                      {pointType(point, row)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </PortalDialog>
      )}

      {settingsOpen && (
        <PortalDialog
          title={MAP_LAYER_SETTINGS_COPY.title}
          onClose={() => setSettingsOpen(false)}
        >
          <form onSubmit={submitSettings} className="flex flex-col gap-4">
            <p className="text-xs leading-6 text-fg-muted">
              {MAP_LAYER_SETTINGS_COPY.note}
            </p>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="mapir-key"
                className="text-xs font-medium text-fg"
              >
                {MAP_LAYER_SETTINGS_COPY.mapirLabel}
              </label>
              <input
                id="mapir-key"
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
              <label
                htmlFor="google-key"
                className="text-xs font-medium text-fg"
              >
                {MAP_LAYER_SETTINGS_COPY.googleLabel}
              </label>
              <input
                id="google-key"
                type="password"
                dir="ltr"
                maxLength={2048}
                autoComplete="off"
                disabled
                value={googleKeyInput}
                onChange={(event) => setGoogleKeyInput(event.target.value)}
                className="w-full cursor-not-allowed rounded-xl border border-line bg-surface-sunken px-3 py-2 text-left text-sm text-fg opacity-60 focus:border-line-focus focus:outline-none"
              />
              <p className="text-xs leading-6 text-fg-muted">
                {MAP_LAYER_SETTINGS_COPY.googleDisabledNote}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-brand-fg">
              <a
                href={MAP_LAYER_SETTINGS_COPY.mapirDocsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                {MAP_LAYER_SETTINGS_COPY.mapirDocsLabel}
              </a>
              <a
                href={MAP_LAYER_SETTINGS_COPY.googleTermsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                {MAP_LAYER_SETTINGS_COPY.googleTermsLabel}
              </a>
              <a
                href={MAP_LAYER_SETTINGS_COPY.googleTerritoriesHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                {MAP_LAYER_SETTINGS_COPY.googleTerritoriesLabel}
              </a>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="rounded-xl border border-line px-3 py-2 text-sm text-fg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="rounded-xl bg-brand px-3 py-2 text-sm font-medium text-on-brand hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {MAP_LAYER_SETTINGS_COPY.submit}
              </button>
            </div>
          </form>
        </PortalDialog>
      )}
    </section>
  );
}

function PortalDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useScrollLock(true);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[85vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl"
      >
        <h3 className="mb-4 text-lg font-bold text-fg">{title}</h3>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export default ReviewMapPanel;
