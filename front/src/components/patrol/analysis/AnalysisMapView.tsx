"use client";

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import dynamic from "next/dynamic";
import html2canvas from "html2canvas";
import toast from "react-hot-toast";

import { fetchOversightList } from "@/app/actions/incident_report/getOversightList";
import type { ChartFilterState } from "@/components/dashboards/ChartsFilterSidebar";
import {
  generateComparisonTitle,
  useMapComparison,
} from "@/context/MapComparisonContext";
import type {
  OversightGeometry,
  OversightListFilters,
  OversightMapPoint,
} from "@/services/report-sources";
import type { accidentSchema } from "@/types/declarations/selectInp";
import { getPatrolErrorMessage } from "@/utils/api-response";
import type { AnalysisFilterValues } from "@/utils/review-analysis";
import { toRequestDate } from "@/utils/review-queue";

// Same dynamic import + placeholder as `/maps/accidents`.
const AccidentMap = dynamic(() => import("@/components/maps/AccidentMap"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-[600px] bg-surface-sunken">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
        <p className="mt-2 text-fg-muted">در حال بارگیری نقشه...</p>
      </div>
    </div>
  ),
});

type ShapeLayer = { getRadius?(): number };

/**
 * Turns a leaflet-draw shape into the polygon the oversight list filters by.
 * Circles arrive as a Point + radius, so they are approximated with a 32-gon —
 * the same conversion `/maps/accidents` uses.
 */
function geometryFromShape(
  geoJSON: GeoJSON.Feature,
  layer?: ShapeLayer,
): OversightGeometry | null {
  if (geoJSON.geometry.type === "Polygon") {
    return {
      type: "Polygon",
      coordinates: (geoJSON.geometry as GeoJSON.Polygon).coordinates as number[][][],
    };
  }

  if (geoJSON.geometry.type === "Point") {
    const [lng, lat] = (geoJSON.geometry as GeoJSON.Point).coordinates;
    const radiusInMeters = layer?.getRadius ? layer.getRadius() : 1000;
    const radiusInDegrees = radiusInMeters / 111320;
    const segments = 32;
    const ring: number[][] = [];
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * 2 * Math.PI;
      ring.push([
        lng + radiusInDegrees * Math.cos(angle),
        lat + radiusInDegrees * Math.sin(angle),
      ]);
    }
    return { type: "Polygon", coordinates: [ring] };
  }

  return null;
}

/** Adapts an oversight map point to the `accidentSchema` the map renders. */
function toAccident(point: OversightMapPoint): accidentSchema | null {
  const coords = point.location?.coordinates;
  if (!coords || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;

  return {
    _id: point._id,
    seri: 0,
    serial: point.serial ?? 0,
    location: { type: "Point", coordinates: [lng, lat] },
    type: point.type,
  } as unknown as accidentSchema;
}

export function AnalysisMapView({
  filters,
  orgId,
  reloadToken,
  captureRef,
}: {
  filters: AnalysisFilterValues;
  orgId?: string;
  reloadToken: number;
  /** Filled with the snapshot routine so the page header can trigger it. */
  captureRef?: MutableRefObject<(() => void) | null>;
}) {
  const [accidents, setAccidents] = useState<accidentSchema[]>([]);
  const [scopeTotal, setScopeTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isPolygonLoading, setIsPolygonLoading] = useState(false);
  const [isCapturingSnapshot, setIsCapturingSnapshot] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shape, setShape] = useState<OversightGeometry | null>(null);
  const [internalReload, setInternalReload] = useState(0);

  const { addComparison } = useMapComparison();
  const shapeRef = useRef<OversightGeometry | null>(null);
  shapeRef.current = shape;

  const listFilters = useMemo<OversightListFilters>(() => {
    const reviewStatus = filters.status
      ? [filters.status]
      : (["approved", "completed"] as const);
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
      ...(shape ? { geometry: shape } : {}),
    };
  }, [filters, orgId, shape]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    if (shape) {
      setIsPolygonLoading(true);
    } else {
      setLoading(true);
    }

    void fetchOversightList(listFilters)
      .then((result) => {
        if (cancelled) return;
        const mapped: accidentSchema[] = [];
        for (const point of result.map?.points ?? []) {
          const next = toAccident(point);
          if (next) mapped.push(next);
        }
        setAccidents(mapped);
        setScopeTotal(result.map?.scopeTotal ?? 0);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setAccidents([]);
        setScopeTotal(0);
        setError(getPatrolErrorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setIsPolygonLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [listFilters, reloadToken, internalReload, shape]);

  const handleShapeDrawn = (
    geoJSON: GeoJSON.Feature,
    layer?: ShapeLayer,
  ) => {
    const next = geometryFromShape(geoJSON, layer);
    if (next) setShape(next);
  };

  const handleShapeRemoved = () => {
    setShape(null);
  };

  const comparisonFilters = useMemo<ChartFilterState>(() => {
    const next: ChartFilterState = {};
    const dateFrom = toRequestDate(filters.dateFrom);
    const dateTo = toRequestDate(filters.dateTo);
    if (dateFrom) next.dateOfAccidentFrom = dateFrom;
    if (dateTo) next.dateOfAccidentTo = dateTo;
    if (filters.collision) next.collisionType = [filters.collision];
    return next;
  }, [filters]);

  const handleCaptureSnapshot = async () => {
    setIsCapturingSnapshot(true);
    try {
      const mapContainer =
        document.querySelector(".leaflet-container") ||
        document.getElementById("map-container");
      if (!mapContainer) {
        toast.error("خطا در پیدا کردن نقشه");
        return;
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const options = {
        backgroundColor: "#ffffff",
        scale: 1,
        useCORS: true,
        allowTaint: true,
        ignoreElements: (element: HTMLElement) =>
          element.classList?.contains("leaflet-draw-toolbar") ||
          element.classList?.contains("leaflet-control-zoom") ||
          element.classList?.contains("leaflet-control-attribution"),
      };

      let dataUrl: string;
      try {
        const canvas = await html2canvas(mapContainer as HTMLElement, options);
        dataUrl = canvas.toDataURL("image/png", 0.9);
      } catch {
        const fallbackOptions = {
          backgroundColor: "#ffffff",
          scale: 0.8,
          useCORS: true,
          allowTaint: true,
        };
        const fallbackCanvas = await html2canvas(
          mapContainer as HTMLElement,
          fallbackOptions,
        );
        dataUrl = fallbackCanvas.toDataURL("image/png", 0.8);
      }

      addComparison({
        imageDataUrl: dataUrl,
        filters: comparisonFilters,
        title: generateComparisonTitle(comparisonFilters),
      });
      toast.success("نقشه با موفقیت برای مقایسه ذخیره شد");
    } catch (cause) {
      console.error("Error capturing snapshot:", cause);
      toast.error("خطا در ذخیره نقشه");
    } finally {
      setIsCapturingSnapshot(false);
    }
  };

  useEffect(() => {
    if (!captureRef) return;
    captureRef.current = () => {
      void handleCaptureSnapshot();
    };
    return () => {
      captureRef.current = null;
    };
  });

  const total = scopeTotal;
  const shown = accidents.length;
  const percent = total > 0 ? ((shown / total) * 100).toFixed(1) : "0";

  return (
    <div className="space-y-0">
      {error && (
        <div className="mb-6 bg-danger-soft border border-danger-border rounded-lg p-4">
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
      )}

      {/* Map Container — same shell as /maps/accidents */}
      <div className="bg-surface rounded-lg shadow-sm overflow-hidden">
        <div id="map-container" className="h-[700px] relative">
          <AccidentMap
            accidents={accidents}
            isLoading={loading}
            onShapeDrawn={handleShapeDrawn}
            onShapeRemoved={handleShapeRemoved}
          />
        </div>
      </div>

      {/* Loading overlay for polygon search */}
      {isPolygonLoading && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[1500]">
          <div className="bg-surface p-6 rounded-lg shadow-lg">
            <div className="flex items-center gap-3">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              <span className="text-fg">در حال جستجو در منطقه انتخاب شده...</span>
            </div>
          </div>
        </div>
      )}

      {/* Loading overlay for snapshot capture */}
      {isCapturingSnapshot && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[1500]">
          <div className="bg-surface p-6 rounded-lg shadow-lg">
            <div className="flex items-center gap-3">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-green-600"></div>
              <span className="text-fg">در حال ذخیره نقشه برای مقایسه...</span>
            </div>
          </div>
        </div>
      )}

      {/* Summary Stats — same cards as /maps/accidents */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface rounded-lg p-4 shadow-sm">
          <h3 className="font-semibold text-fg mb-2">کل تصادفات</h3>
          <p className="text-2xl font-bold text-brand-fg">
            {total.toLocaleString("fa-IR")}
          </p>
          <p className="text-sm text-fg-muted">در پایگاه داده</p>
        </div>

        <div className="bg-surface rounded-lg p-4 shadow-sm">
          <h3 className="font-semibold text-fg mb-2">نمایش داده شده</h3>
          <p className="text-2xl font-bold text-success-fg">
            {shown.toLocaleString("fa-IR")}
          </p>
          <p className="text-sm text-fg-muted">روی نقشه</p>
        </div>

        <div className="bg-surface rounded-lg p-4 shadow-sm">
          <h3 className="font-semibold text-fg mb-2">درصد نمایش</h3>
          <p className="text-2xl font-bold text-purple-600">{percent}%</p>
          <p className="text-sm text-fg-muted">از کل داده‌ها</p>
        </div>
      </div>
    </div>
  );
}
