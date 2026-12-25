"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { Button } from "@/components/atoms/Button";
import { Notice } from "@/components/patrol/ui";
import { ReviewMap, type ReviewMapPoint } from "@/components/patrol/map/ReviewMap";
import { SelectField, SingleRefField } from "@/components/patrol/editor/shared";
import type { ReviewEditorController } from "@/components/patrol/editor/ReviewCaseEditor";
import type { GeoPoint } from "@/types/patrol";
import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";
import { useScrollLock } from "@/hooks/useScrollLock";
import {
  directionChoices,
  parseLocationInput,
} from "@/utils/review-edit";
import {
  pointLatLng,
  roundCoordinate,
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

const CASE_MAP_ZOOM = 14.5;

const LOCATION_LOCKED_MESSAGE =
  "اصلاح موقعیت مکانی در وضعیت فعلی پرونده مجاز نیست.";
const LOCATION_HELP_TOAST =
  "برای اصلاح موقعیت، روی نقطه موردنظر نقشه کلیک کنید و سپس ذخیره موقعیت را بزنید.";

const coordinatePair = (
  location?: GeoPoint,
): { lat: string; lng: string } | null => {
  const coordinates = location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;
  return { lat: String(coordinates[1]), lng: String(coordinates[0]) };
};

const pointKey = (location?: GeoPoint): string => {
  const pair = coordinatePair(location);
  return pair ? `${pair.lng},${pair.lat}` : "";
};

export function ReviewLocationCard({
  report,
  source,
  editor,
}: {
  report: ReportDetailDoc;
  source: ReportSource;
  editor: ReviewEditorController;
}) {
  const draft = editor.draft;
  const draftLocation = draft.location;
  const draftLatLng = useMemo(
    () => pointLatLng(draftLocation),
    [draftLocation],
  );
  const markerPoints = useMemo<ReviewMapPoint[]>(() => {
    if (!draftLatLng) return [];
    return [{
      id: "review-location",
      lat: draftLatLng.lat,
      lng: draftLatLng.lng,
      report_id: report.report_id,
      serial: report.serial,
      review_status: report.review_status,
      source,
      has_facility_damage: source === "accident"
        ? (report.facility_damage_dtos?.length ?? 0) > 0
        : undefined,
    }];
  }, [draftLatLng, report, source]);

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
  const [fitKey, setFitKey] = useState(1);
  const [pending, setPending] = useState(false);
  const [latText, setLatText] = useState(
    () => coordinatePair(draftLocation)?.lat ?? "",
  );
  const [lngText, setLngText] = useState(
    () => coordinatePair(draftLocation)?.lng ?? "",
  );
  const lastKey = useRef(pointKey(draftLocation));
  const wasEditing = useRef(editor.locationEditing);
  const mapWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const key = pointKey(draftLocation);
    if (key === lastKey.current) return;
    lastKey.current = key;
    const pair = coordinatePair(draftLocation);
    setLatText(pair?.lat ?? "");
    setLngText(pair?.lng ?? "");
  }, [draftLocation]);

  useEffect(() => {
    if (wasEditing.current === editor.locationEditing) return;
    wasEditing.current = editor.locationEditing;
    setFitKey((value) => value + 1);
  }, [editor.locationEditing]);

  const coordinateError = latText.trim() || lngText.trim()
    ? parseLocationInput(latText, lngText).error
    : undefined;

  const focusMap = () => {
    const mapElement =
      mapWrapRef.current?.querySelector<HTMLElement>('[tabindex="0"]');
    mapElement?.focus({ preventScroll: true });
  };

  const startEditing = () => {
    if (!editor.canEditFields) {
      toast.error(LOCATION_LOCKED_MESSAGE);
      return;
    }
    editor.setLocationEditing(true);
    focusMap();
    toast(LOCATION_HELP_TOAST);
  };

  const handlePick = (picked: {
    type: "Point";
    coordinates: [number, number];
  }) => {
    if (!editor.locationEditing || !editor.canEditFields) return;
    const next: GeoPoint = {
      type: "Point",
      coordinates: [
        roundCoordinate(picked.coordinates[0]),
        roundCoordinate(picked.coordinates[1]),
      ],
    };
    lastKey.current = pointKey(next);
    const pair = coordinatePair(next);
    setLatText(pair?.lat ?? "");
    setLngText(pair?.lng ?? "");
    editor.update((current) => ({ ...current, location: next }));
  };

  const applyCoordinates = (nextLat: string, nextLng: string) => {
    if (!editor.locationEditing) return;
    setLatText(nextLat);
    setLngText(nextLng);
    if (!nextLat.trim() && !nextLng.trim()) {
      lastKey.current = "";
      editor.update((current) => ({ ...current, location: undefined }));
      return;
    }
    const parsed = parseLocationInput(nextLat, nextLng);
    if (parsed.point) {
      lastKey.current = pointKey(parsed.point);
      editor.update((current) => ({
        ...current,
        location: parsed.point,
      }));
      return;
    }
    const sentinel: GeoPoint = { type: "Point", coordinates: [999, 999] };
    lastKey.current = pointKey(sentinel);
    editor.update((current) => ({ ...current, location: sentinel }));
  };

  const saveLocation = async () => {
    if (pending) return;
    setPending(true);
    try {
      await editor.saveLocation();
    } finally {
      setPending(false);
    }
  };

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
  const directionValue =
    directionChoices(draft.travel_direction)
      .find((option) => option.value === draft.travel_direction?.trim())
      ?.value ?? "";
  const editing = editor.locationEditing && editor.canEditFields;

  return (
    <section
      className="rounded-2xl border border-line bg-surface/75 p-4"
      aria-labelledby="review-location-title"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="review-location-title" className="text-sm font-semibold text-fg">
          موقعیت مکانی
        </h2>
        {!editor.locationEditing && (
          <Button
            variant="secondary"
            size="sm"
            onClick={startEditing}
            aria-disabled={!editor.canEditFields}
          >
            اصلاح موقعیت مکانی
          </Button>
        )}
      </div>

      {!editor.canEditFields && (
        <div className="mb-3">
          <Notice tone="amber">{LOCATION_LOCKED_MESSAGE}</Notice>
        </div>
      )}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-fg-muted">
        <span role="status">{layerStatusMessage(layer, currentPhase)}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {showRetry && (
            <button
              type="button"
              onClick={() => {
                setStatuses((previous) => ({
                  ...previous,
                  [layer]: "loading",
                }));
                setRetryTokens((previous) => ({
                  ...previous,
                  [layer]: (previous[layer] ?? 0) + 1,
                }));
              }}
              className="rounded-lg border border-line px-2 py-1 text-[11px] font-medium text-fg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              تلاش دوباره
            </button>
          )}
          <button
            type="button"
            onClick={() => setFitKey((value) => value + 1)}
            aria-label="نمایش موقعیت گزارش"
            title="نمایش موقعیت گزارش"
            className="rounded-lg border border-line px-2 py-1 text-[11px] font-medium text-fg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            ◎ نمایش موقعیت گزارش
          </button>
        </div>
      </div>

      <div ref={mapWrapRef}>
        <ReviewMap
          points={markerPoints}
          centerPoint={draftLatLng}
          fitKey={fitKey}
          focusZoom={CASE_MAP_ZOOM}
          picker={editing}
          onPick={handlePick}
          layer={layer}
          onLayerChange={handleLayerChange}
          mapKeys={keys}
          retryToken={retryTokens[layer] ?? 0}
          onLayerStatus={handleLayerStatus}
          onOpenSettings={openSettings}
          heightClass="h-[220px]"
        />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="editor-latitude"
            className="text-right text-xs font-medium text-fg-muted"
          >
            عرض جغرافیایی
          </label>
          <input
            id="editor-latitude"
            name="editor-latitude"
            dir="ltr"
            inputMode="decimal"
            value={latText}
            disabled={!editing}
            onChange={(event) => applyCoordinates(event.target.value, lngText)}
            className={`w-full rounded-xl border bg-surface-sunken px-3 py-2 text-left text-sm text-fg outline-none transition-colors duration-200 focus:border-blue-400/50 disabled:cursor-not-allowed disabled:opacity-60 ${
              coordinateError
                ? "border-rose-400/50"
                : "border-line hover:border-line-strong"
            }`}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="editor-longitude"
            className="text-right text-xs font-medium text-fg-muted"
          >
            طول جغرافیایی
          </label>
          <input
            id="editor-longitude"
            name="editor-longitude"
            dir="ltr"
            inputMode="decimal"
            value={lngText}
            disabled={!editing}
            onChange={(event) => applyCoordinates(latText, event.target.value)}
            className={`w-full rounded-xl border bg-surface-sunken px-3 py-2 text-left text-sm text-fg outline-none transition-colors duration-200 focus:border-blue-400/50 disabled:cursor-not-allowed disabled:opacity-60 ${
              coordinateError
                ? "border-rose-400/50"
                : "border-line hover:border-line-strong"
            }`}
          />
        </div>
      </div>
      {coordinateError && (
        <p className="mt-1 text-xs font-medium text-rose-400">
          {coordinateError}
        </p>
      )}

      <div className="mt-3 grid grid-cols-1 gap-2">
        <SelectField
          id="editor-location-direction"
          label="جهت حرکت"
          value={directionValue}
          options={directionChoices(draft.travel_direction)}
          placeholder="انتخاب کنید"
          disabled={!editing}
          onChange={(value) =>
            editor.update((current) => ({
              ...current,
              travel_direction: value || undefined,
            }))}
        />
        {source === "accident" && (
          <SingleRefField
            id="editor-location-lane"
            label="خط / باند"
            options={editor.lookups.position ?? []}
            value={draft.lane}
            disabled={!editing}
            onChange={(lane) =>
              editor.update((current) => ({ ...current, lane }))}
          />
        )}
      </div>

      {editor.locationError && (
        <div className="mt-3">
          <Notice tone="rose">{editor.locationError}</Notice>
        </div>
      )}

      {editor.locationEditing && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={!editor.canEditFields || pending}
            loading={pending}
            onClick={() => void saveLocation()}
          >
            ذخیره موقعیت
          </Button>
          <Button
            variant="neutral"
            size="sm"
            disabled={pending}
            onClick={() => editor.cancelLocation()}
          >
            لغو جابه‌جایی
          </Button>
          <span className="text-[11px] text-fg-muted">
            {editor.locationDirty
              ? "تغییرات موقعیت ذخیره‌نشده"
              : "بدون تغییر موقعیت"}
          </span>
        </div>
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
                htmlFor="review-location-mapir-key"
                className="text-xs font-medium text-fg"
              >
                {MAP_LAYER_SETTINGS_COPY.mapirLabel}
              </label>
              <input
                id="review-location-mapir-key"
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
                htmlFor="review-location-google-key"
                className="text-xs font-medium text-fg"
              >
                {MAP_LAYER_SETTINGS_COPY.googleLabel}
              </label>
              <input
                id="review-location-google-key"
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
