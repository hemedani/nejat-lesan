"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polygon,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import toast from "react-hot-toast";
import type { ReviewMapPoint } from "./ReviewMap";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  FALLBACK_CENTER,
  boundsForPoints,
  canZoomSeparate,
  draftToShape,
  groupMarkers,
  pinColor,
  pinTone,
  project,
  roundCoordinate,
  unproject,
  shapeToGeoJsonPolygon,
  type LatLng,
  type MapDraft,
  type MapShape,
} from "@/utils/review-map-geo";
import {
  REVIEW_MAP_LAYERS,
  layerAvailability,
  tileUrl,
  type MapKeys,
  type MapLayerId,
  type MapLayerStatusPhase,
} from "@/utils/review-map-layers";

type DrawMode = "polygon" | "rectangle" | "circle" | null;

type ReviewMapClientProps = {
  points: ReviewMapPoint[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  onOpen?: (id: string) => void;
  onClusterOpen?: (points: ReviewMapPoint[]) => void;
  onSameLocationOpen?: (points: ReviewMapPoint[]) => void;
  shape?: MapShape | null;
  onShapeChange?: (shape: MapShape | null) => void;
  fitKey?: number;
  focusZoom?: number;
  centerPoint?: LatLng | null;
  drawingEnabled?: boolean;
  picker?: boolean;
  pickedPoint?: LatLng | null;
  onPick?: (point: { type: "Point"; coordinates: [number, number] }) => void;
  layer: MapLayerId;
  onLayerChange: (layer: MapLayerId) => void;
  mapKeys: MapKeys;
  retryToken: number;
  onLayerStatus?: (status: {
    layer: MapLayerId;
    phase: MapLayerStatusPhase;
  }) => void;
  onOpenSettings?: () => void;
  interactive?: boolean;
  showControls?: boolean;
  heightClass?: string;
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const pointNumber = (point: ReviewMapPoint): string =>
  point.report_id ??
  (typeof point.serial === "number" ? String(point.serial) : "گزارش");

const pointType = (point: ReviewMapPoint): string =>
  point.type?.name ?? point.group_title ?? "تصادف";

const sameLocation = (markers: ReviewMapPoint[]): boolean => {
  if (markers.length < 2) return false;
  const first = markers[0];
  return markers.every(
    (marker) =>
      roundCoordinate(marker.lat) === roundCoordinate(first.lat) &&
      roundCoordinate(marker.lng) === roundCoordinate(first.lng),
  );
};

const geoJsonToPositions = (
  geometry: { coordinates: number[][][] } | null,
): [number, number][] => {
  if (!geometry) return [];
  return geometry.coordinates[0].map(([lng, lat]) => [lat, lng]);
};

export default function ReviewMapClient({
  points,
  selectedId,
  onSelect,
  onOpen,
  onClusterOpen,
  onSameLocationOpen,
  shape,
  onShapeChange,
  fitKey = 0,
  focusZoom,
  centerPoint,
  drawingEnabled = false,
  picker = false,
  pickedPoint,
  onPick,
  layer,
  onLayerChange,
  mapKeys,
  retryToken,
  onLayerStatus,
  onOpenSettings,
  interactive = true,
  showControls = true,
}: ReviewMapClientProps) {
  const [map, setMap] = useState<L.Map | null>(null);
  const [zoom, setZoom] = useState(() => {
    const initial = pickedPoint ?? centerPoint;
    if (initial) return 14;
    return boundsForPoints(points.map((point) => ({ lat: point.lat, lng: point.lng }))).zoom;
  });
  const [viewVersion, setViewVersion] = useState(0);
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [drawMenuOpen, setDrawMenuOpen] = useState(false);
  const [drawMode, setDrawMode] = useState<DrawMode>(null);
  const [draft, setDraft] = useState<MapDraft>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<MapDraft>(null);
  const pointsRef = useRef(points);
  pointsRef.current = points;
  const statusCallbackRef = useRef(onLayerStatus);
  statusCallbackRef.current = onLayerStatus;

  const initialViewRef = useRef<{ center: LatLng; zoom: number } | null>(null);
  if (!initialViewRef.current) {
    const initial = pickedPoint ?? centerPoint;
    if (initial) {
      initialViewRef.current = { center: { lat: initial.lat, lng: initial.lng }, zoom: 14 };
    } else {
      initialViewRef.current = boundsForPoints(
        points.map((point) => ({ lat: point.lat, lng: point.lng })),
      );
    }
  }

  const setDraftState = useCallback((value: MapDraft) => {
    draftRef.current = value;
    setDraft(value);
  }, []);

  const tileLayerUrl = tileUrl(layer, mapKeys);
  const layerDefinition = REVIEW_MAP_LAYERS.find((entry) => entry.id === layer);
  const tileStatsRef = useRef({ loaded: 0, errored: 0 });

  const reportLayerStatus = useCallback(
    (phase: MapLayerStatusPhase) => {
      statusCallbackRef.current?.({ layer, phase });
    },
    [layer],
  );

  useEffect(() => {
    tileStatsRef.current = { loaded: 0, errored: 0 };
    reportLayerStatus("loading");
  }, [layer, retryToken, reportLayerStatus]);

  useEffect(() => {
    if (!map) return;
    const container = map.getContainer();
    container.style.cursor = drawMode || picker ? "crosshair" : "";
    if (drawMode) {
      map.dragging.disable();
      map.doubleClickZoom.disable();
    } else {
      map.dragging.enable();
      map.doubleClickZoom.enable();
    }
    return () => {
      container.style.cursor = "";
    };
  }, [map, drawMode, picker]);

  useEffect(() => {
    if (!layerMenuOpen && !drawMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest("[data-map-menu]")
      ) {
        return;
      }
      setLayerMenuOpen(false);
      setDrawMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [layerMenuOpen, drawMenuOpen]);

  const handleViewport = useCallback((nextZoom: number) => {
    setZoom(nextZoom);
    setViewVersion((version) => version + 1);
  }, []);

  const groups = useMemo(
    () => groupMarkers(points, zoom),
    [points, zoom],
  );

  const selectedPoint = useMemo(
    () => points.find((point) => point.id === selectedId) ?? null,
    [points, selectedId],
  );
  const selectedPointRef = useRef(selectedPoint);
  selectedPointRef.current = selectedPoint;

  const selectedScreenPoint = useMemo(() => {
    if (!map || !selectedPoint) return null;
    const pixel = map.latLngToContainerPoint([selectedPoint.lat, selectedPoint.lng]);
    return { x: pixel.x, y: pixel.y };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selectedPoint, viewVersion]);

  const canDraw = drawingEnabled && Boolean(onShapeChange);
  const isInteractive = interactive !== false;

  const zoomTo = useCallback(
    (nextZoom: number) => {
      if (!map) return;
      map.setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom)));
    },
    [map],
  );

  const fitAll = useCallback(() => {
    if (!map) return;
    const view = boundsForPoints(
      pointsRef.current.map((point) => ({ lat: point.lat, lng: point.lng })),
    );
    map.setView([view.center.lat, view.center.lng], view.zoom);
  }, [map]);

  const focusSelected = useCallback(() => {
    if (!map) return;
    const target =
      selectedPointRef.current ??
      (pickedPoint ? { lat: pickedPoint.lat, lng: pickedPoint.lng } : null);
    if (!target) return;
    map.setView(
      [target.lat, target.lng],
      Math.max(map.getZoom(), 10.5),
    );
  }, [map, pickedPoint]);

  const finishDraft = useCallback(
    (value: MapDraft) => {
      const nextShape = draftToShape(value);
      if (!nextShape) {
        toast.error("برای انتخاب محدوده چندضلعی حداقل سه نقطه مشخص کنید.");
        return;
      }
      setDraftState(null);
      setDrawMode(null);
      setDrawMenuOpen(false);
      onShapeChange?.(nextShape);
      toast.success("فیلتر مکانی اعمال شد.");
    },
    [onShapeChange, setDraftState],
  );

  const clearShape = useCallback(() => {
    setDraftState(null);
    setDrawMode(null);
    setDrawMenuOpen(false);
    onShapeChange?.(null);
    toast.success("محدوده انتخابی حذف شد.");
  }, [onShapeChange, setDraftState]);

  const startDrawing = useCallback(
    (mode: Exclude<DrawMode, null>) => {
      setDraftState(null);
      setDrawMode(mode);
      setDrawMenuOpen(false);
      setLayerMenuOpen(false);
    },
    [setDraftState],
  );

  const startEditingShape = useCallback(() => {
    if (!shape) return;
    onShapeChange?.(null);
    startDrawing(shape.type);
  }, [onShapeChange, shape, startDrawing]);

  const cancelDrawing = useCallback(() => {
    setDraftState(null);
    setDrawMode(null);
    setLayerMenuOpen(false);
    setDrawMenuOpen(false);
  }, [setDraftState]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      target.closest("input, textarea, select, button, a, [contenteditable='true']")
    ) {
      return;
    }
    if (event.key === "Escape") {
      cancelDrawing();
      return;
    }
    if (!map) return;
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      const distance = 55;
      if (event.key === "ArrowRight") map.panBy([distance, 0]);
      if (event.key === "ArrowLeft") map.panBy([-distance, 0]);
      if (event.key === "ArrowUp") map.panBy([0, -distance]);
      if (event.key === "ArrowDown") map.panBy([0, distance]);
      return;
    }
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      zoomTo(map.getZoom() + 1);
      return;
    }
    if (event.key === "-") {
      event.preventDefault();
      zoomTo(map.getZoom() - 1);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      fitAll();
      return;
    }
    if (event.key === "Enter" && selectedPointRef.current && onOpen) {
      const active = document.activeElement;
      if (!active || active === rootRef.current) {
        event.preventDefault();
        onOpen(selectedPointRef.current.id);
      }
    }
  };

  const selectionGeometry = shapeToGeoJsonPolygon(shape ?? null);
  const draftShape = draftToShape(draft);
  const draftGeometry = draftShape ? shapeToGeoJsonPolygon(draftShape) : null;
  const selectionPositions = geoJsonToPositions(selectionGeometry);
  const draftPositions = geoJsonToPositions(draftGeometry);
  const polygonDraftPoints = draft?.type === "polygon" ? draft.points : [];

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="relative h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
    >
      <MapContainer
        center={[
          initialViewRef.current.center.lat,
          initialViewRef.current.center.lng,
        ]}
        zoom={initialViewRef.current.zoom}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        zoomSnap={0.5}
        scrollWheelZoom={isInteractive}
        dragging={!drawMode}
        zoomControl={false}
        className="h-full w-full"
      >
        <MapBridge
          setMap={setMap}
          points={points}
          selectedId={selectedId}
          selectedPoint={selectedPoint}
          centerPoint={centerPoint}
          fitKey={fitKey}
          focusZoom={focusZoom}
          onViewport={handleViewport}
        />
        {tileLayerUrl && (
          <TileLayer
            key={`${layer}:${retryToken}`}
            url={tileLayerUrl}
            tileSize={256}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            attribution={layerDefinition?.attribution ?? ""}
            eventHandlers={{
              loading: () => {
                tileStatsRef.current = { loaded: 0, errored: 0 };
                reportLayerStatus("loading");
              },
              tileload: () => {
                tileStatsRef.current.loaded += 1;
                if (tileStatsRef.current.errored > 0) {
                  reportLayerStatus("partial");
                }
              },
              tileerror: () => {
                tileStatsRef.current.errored += 1;
                if (tileStatsRef.current.loaded > 0) {
                  reportLayerStatus("partial");
                } else {
                  reportLayerStatus("error");
                }
              },
              load: () => {
                const { loaded, errored } = tileStatsRef.current;
                if (errored > 0) {
                  reportLayerStatus(loaded > 0 ? "partial" : "error");
                } else {
                  reportLayerStatus("ready");
                }
              },
            }}
          />
        )}

        <MapInteraction
          picker={picker}
          onPick={onPick}
          drawMode={drawMode}
          draftRef={draftRef}
          setDraftState={setDraftState}
          finishDraft={finishDraft}
        />

        {selectionPositions.length > 2 && (
          <Polygon
            positions={selectionPositions}
            pathOptions={{
              color: "#2563eb",
              weight: 2,
              fillColor: "#2563eb",
              fillOpacity: 0.12,
            }}
          />
        )}
        {draftPositions.length > 2 && (
          <Polygon
            positions={draftPositions}
            pathOptions={{
              color: "#f59e0b",
              weight: 2,
              dashArray: "6 6",
              fillColor: "#f59e0b",
              fillOpacity: 0.1,
            }}
          />
        )}
        {polygonDraftPoints.length > 0 && polygonDraftPoints.length < 3 && (
          <Polygon
            positions={polygonDraftPoints.map((point) => {
              const { lat, lng } = unproject(point);
              return [lat, lng] as [number, number];
            })}
            pathOptions={{ color: "#f59e0b", weight: 2, dashArray: "4 4", fillOpacity: 0 }}
          />
        )}

        {groups.map((group) => {
          if (group.markers.length > 1) {
            const count = group.markers.length;
            const icon = L.divIcon({
              className: "",
              html: `<div class="flex h-9 min-w-9 items-center justify-center rounded-full border-2 border-surface bg-brand px-2 text-xs font-bold text-on-brand shadow-md" role="button" aria-label="${escapeHtml(
                `${count} گزارش نزدیک به هم؛ برای بزرگ‌نمایی یا انتخاب کلیک کنید`,
              )}">${count.toLocaleString("fa-IR")}</div>`,
              iconSize: [36, 36],
              iconAnchor: [18, 18],
            });
            return (
              <Marker
                key={group.key}
                position={[group.lat, group.lng]}
                icon={icon}
                title={`${count} گزارش نزدیک به هم`}
                eventHandlers={{
                  click: () => {
                    if (!map) return;
                    if (canZoomSeparate(group, map.getZoom())) {
                      const nextZoom = Math.min(
                        MAX_ZOOM,
                        map.getZoom() + 1.5,
                      );
                      map.setView([group.lat, group.lng], nextZoom);
                    } else if (sameLocation(group.markers)) {
                      onSameLocationOpen?.(group.markers);
                    } else {
                      onClusterOpen?.(group.markers);
                    }
                  },
                }}
              />
            );
          }

          const point = group.markers[0];
          const tone = pinTone(point);
          const color = pinColor(tone);
          const isSelected = point.id === selectedId;
          const label = `${pointNumber(point)} · ${pointType(point)}`;
          const icon = L.divIcon({
            className: "",
            html: `<div class="flex h-8 w-8 items-center justify-center rounded-full border-2 ${
              isSelected ? "border-fg ring-2 ring-brand" : "border-surface"
            } shadow-md" style="background:${color}" role="button" aria-label="${escapeHtml(
              label,
            )}"><span class="text-[10px] font-bold text-on-brand">${escapeHtml(
              pointType(point).slice(0, 1),
            )}</span></div>`,
            iconSize: isSelected ? [38, 38] : [32, 32],
            iconAnchor: isSelected ? [19, 19] : [16, 16],
          });
          return (
            <Marker
              key={point.id}
              position={[point.lat, point.lng]}
              icon={icon}
              title={label}
              eventHandlers={{
                click: () => onSelect?.(point.id),
                dblclick: () => onOpen?.(point.id),
              }}
            />
          );
        })}

        {picker && pickedPoint && (
          <Marker
            position={[pickedPoint.lat, pickedPoint.lng]}
            icon={L.divIcon({
              className: "",
              html: `<div class="flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface bg-brand shadow-md" role="button" aria-label="موقعیت انتخاب‌شده"><span class="h-2 w-2 rounded-full bg-on-brand"></span></div>`,
              iconSize: [32, 32],
              iconAnchor: [16, 16],
            })}
            title="موقعیت انتخاب‌شده"
          />
        )}
      </MapContainer>

      {selectedScreenPoint && selectedId && onOpen && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen(selectedId);
          }}
          aria-label="باز کردن گزارش انتخاب‌شده"
          title="باز کردن گزارش انتخاب‌شده"
          className="absolute z-[1200] flex h-7 w-7 -translate-x-1/2 -translate-y-[180%] items-center justify-center rounded-full border border-line bg-surface-raised text-sm font-bold text-fg shadow-lg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          style={{
            left: selectedScreenPoint.x,
            top: selectedScreenPoint.y,
          }}
        >
          ↗
        </button>
      )}

      {showControls && (
      <div
        data-map-menu
        className="absolute left-3 top-3 z-[1100] flex flex-col gap-2"
      >
        <div className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface-raised shadow-lg">
          <button
            type="button"
            onClick={() => zoomTo((map?.getZoom() ?? zoom) + 1)}
            disabled={(map?.getZoom() ?? zoom) >= MAX_ZOOM}
            aria-label="بزرگ‌نمایی"
            title="بزرگ‌نمایی"
            className="flex h-9 w-9 items-center justify-center text-lg font-bold text-fg hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => zoomTo((map?.getZoom() ?? zoom) - 1)}
            disabled={(map?.getZoom() ?? zoom) <= MIN_ZOOM}
            aria-label="کوچک‌نمایی"
            title="کوچک‌نمایی"
            className="flex h-9 w-9 items-center justify-center border-t border-line text-lg font-bold text-fg hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            −
          </button>
        </div>

        <div className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface-raised shadow-lg">
          <button
            type="button"
            onClick={focusSelected}
            disabled={!selectedPoint && !pickedPoint}
            aria-label="نمایش موقعیت انتخاب‌شده"
            title="نمایش موقعیت انتخاب‌شده"
            className="flex h-9 w-9 items-center justify-center text-sm font-bold text-fg hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            ◎
          </button>
          <button
            type="button"
            onClick={fitAll}
            aria-label="نمای کامل مسیر"
            title="نمای کامل مسیر"
            className="flex h-9 w-9 items-center justify-center border-t border-line text-sm font-bold text-fg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            ⛶
          </button>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setLayerMenuOpen((open) => !open);
              setDrawMenuOpen(false);
            }}
            aria-label="لایه نقشه"
            aria-expanded={layerMenuOpen}
            title="لایه نقشه"
            className="flex h-9 items-center justify-center rounded-xl border border-line bg-surface-raised px-2 text-xs font-medium text-fg shadow-lg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {layerDefinition?.short ?? layer}
          </button>
          {layerMenuOpen && (
            <div
              role="menu"
              aria-label="لایه نقشه"
              className="absolute left-0 mt-1 w-64 rounded-xl border border-line bg-surface-raised p-2 shadow-xl"
            >
              {REVIEW_MAP_LAYERS.map((definition) => {
                const availability = layerAvailability(definition.id, mapKeys);
                const selected = layer === definition.id;
                return (
                  <div key={definition.id} className="mb-1">
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      disabled={!availability.available}
                      onClick={() => {
                        if (!availability.available) return;
                        onLayerChange(definition.id);
                        setLayerMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-right text-sm text-fg hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span>{definition.label}</span>
                      {selected && <span aria-hidden="true">✓</span>}
                      {!availability.available && (
                        <span className="text-[11px] text-fg-muted">نیازمند دسترسی</span>
                      )}
                    </button>
                    {!availability.available && availability.reason && (
                      <p className="px-2 pb-1 text-[11px] leading-5 text-fg-faint">
                        {availability.reason}
                      </p>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setLayerMenuOpen(false);
                  onOpenSettings?.();
                }}
                className="mt-1 w-full rounded-lg border border-line px-2 py-2 text-right text-xs font-medium text-fg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                تنظیم دسترسی نقشه
              </button>
            </div>
          )}
        </div>

        {canDraw && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setDrawMenuOpen((open) => !open);
                setLayerMenuOpen(false);
              }}
              aria-label="ترسیم محدوده"
              aria-expanded={drawMenuOpen}
              title="ترسیم محدوده"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface-raised text-sm font-bold text-fg shadow-lg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              ✎
            </button>
            {drawMenuOpen && (
              <div
                role="menu"
                aria-label="ترسیم محدوده"
                className="absolute left-0 mt-1 w-56 rounded-xl border border-line bg-surface-raised p-2 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => startDrawing("polygon")}
                  className="w-full rounded-lg px-2 py-2 text-right text-sm text-fg hover:bg-surface-hover"
                >
                  ترسیم چندضلعی
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => startDrawing("rectangle")}
                  className="w-full rounded-lg px-2 py-2 text-right text-sm text-fg hover:bg-surface-hover"
                >
                  ترسیم مستطیل
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => startDrawing("circle")}
                  className="w-full rounded-lg px-2 py-2 text-right text-sm text-fg hover:bg-surface-hover"
                >
                  ترسیم دایره
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!shape}
                  onClick={startEditingShape}
                  className="w-full rounded-lg px-2 py-2 text-right text-sm text-fg hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  ویرایش محدوده
                </button>
              </div>
            )}
          </div>
        )}

        {canDraw && shape && (
          <button
            type="button"
            onClick={clearShape}
            aria-label="حذف محدوده ترسیم‌شده"
            title="حذف محدوده ترسیم‌شده"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface-raised text-sm font-bold text-danger-fg shadow-lg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            ✕
          </button>
        )}

      </div>
      )}
    </div>
  );
}

function MapBridge({
  setMap,
  points,
  selectedId,
  selectedPoint,
  centerPoint,
  fitKey,
  focusZoom,
  onViewport,
}: {
  setMap: (map: L.Map | null) => void;
  points: ReviewMapPoint[];
  selectedId?: string;
  selectedPoint: ReviewMapPoint | null;
  centerPoint?: LatLng | null;
  fitKey: number;
  focusZoom?: number;
  onViewport: (zoom: number) => void;
}) {
  const map = useMap();
  const pointsRef = useRef<ReviewMapPoint[]>(points);
  pointsRef.current = points;
  const selectedRef = useRef(selectedPoint);
  selectedRef.current = selectedPoint;
  const centerRef = useRef(centerPoint);
  centerRef.current = centerPoint;

  useEffect(() => {
    setMap(map);
    return () => setMap(null);
  }, [map, setMap]);

  useEffect(() => {
    const handleViewport = () => onViewport(map.getZoom());
    handleViewport();
    map.on("zoomend moveend resize", handleViewport);
    return () => {
      map.off("zoomend moveend resize", handleViewport);
    };
  }, [map, onViewport]);

  useEffect(() => {
    if (!selectedId || !selectedRef.current) return;
    const point = selectedRef.current;
    map.setView(
      [point.lat, point.lng],
      Math.max(map.getZoom(), 10.5),
    );
  }, [map, selectedId, selectedPoint?.lat, selectedPoint?.lng]);

  useEffect(() => {
    const point = centerRef.current;
    if (!point) return;
    map.setView(
      [point.lat, point.lng],
      Math.max(map.getZoom(), 10.5),
    );
  }, [map, centerPoint?.lat, centerPoint?.lng]);

  useEffect(() => {
    if (fitKey <= 0) return;
    map.invalidateSize();
    const targetPoints = pointsRef.current.map((point) => ({
      lat: point.lat,
      lng: point.lng,
    }));
    const view = targetPoints.length > 0
      ? boundsForPoints(targetPoints)
      : {
        center: centerRef.current ?? FALLBACK_CENTER,
        zoom: focusZoom ?? MIN_ZOOM,
      };
    const zoom = targetPoints.length === 1
      ? (focusZoom ?? view.zoom)
      : view.zoom;
    map.setView([view.center.lat, view.center.lng], zoom);
  }, [map, fitKey, focusZoom]);

  return null;
}

function MapInteraction({
  picker,
  onPick,
  drawMode,
  draftRef,
  setDraftState,
  finishDraft,
}: {
  picker: boolean;
  onPick?: (point: { type: "Point"; coordinates: [number, number] }) => void;
  drawMode: DrawMode;
  draftRef: React.MutableRefObject<MapDraft>;
  setDraftState: (value: MapDraft) => void;
  finishDraft: (value: MapDraft) => void;
}) {
  useMapEvents({
    click(event) {
      if (picker) {
        onPick?.({
          type: "Point",
          coordinates: [
            roundCoordinate(event.latlng.lng),
            roundCoordinate(event.latlng.lat),
          ],
        });
        return;
      }
      if (drawMode !== "polygon") return;
      const world = project(event.latlng.lat, event.latlng.lng);
      const current = draftRef.current;
      if (current && current.type === "polygon") {
        const last = current.points[current.points.length - 1];
        if (last && Math.abs(last.x - world.x) < 1e-10 && Math.abs(last.y - world.y) < 1e-10) {
          return;
        }
        setDraftState({
          type: "polygon",
          points: [...current.points, world],
        });
      } else {
        setDraftState({ type: "polygon", points: [world] });
      }
    },
    dblclick(event) {
      if (drawMode !== "polygon") return;
      event.originalEvent?.preventDefault?.();
      const current = draftRef.current;
      if (current && current.type === "polygon" && current.points.length >= 3) {
        finishDraft(current);
      } else {
        toast.error("برای انتخاب محدوده چندضلعی حداقل سه نقطه مشخص کنید.");
      }
    },
    mousedown(event) {
      if (picker || (drawMode !== "rectangle" && drawMode !== "circle")) return;
      if ("button" in event.originalEvent && event.originalEvent.button !== 0) return;
      const world = project(event.latlng.lat, event.latlng.lng);
      if (drawMode === "rectangle") {
        setDraftState({ type: "rectangle", start: world, current: world });
      } else {
        setDraftState({ type: "circle", center: world, current: world });
      }
    },
    mousemove(event) {
      if (picker || (drawMode !== "rectangle" && drawMode !== "circle")) return;
      const current = draftRef.current;
      if (!current) return;
      if (current.type !== drawMode) return;
      const world = project(event.latlng.lat, event.latlng.lng);
      if (current.type === "rectangle") {
        setDraftState({ ...current, current: world });
      } else {
        setDraftState({ ...current, current: world });
      }
    },
    mouseup() {
      if (picker || (drawMode !== "rectangle" && drawMode !== "circle")) return;
      const current = draftRef.current;
      if (!current) return;
      if (current.type === "rectangle" || current.type === "circle") {
        finishDraft(current);
      }
    },
  });

  return null;
}
