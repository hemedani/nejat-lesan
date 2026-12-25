"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { fetchOversightList } from "@/app/actions/incident_report/getOversightList";
import { Button } from "@/components/atoms/Button";
import { ReviewMapPanel } from "@/components/patrol/map/ReviewMapPanel";
import { ReviewQueueFilters } from "@/components/patrol/ReviewQueueFilters";
import { ReviewQueueTable } from "@/components/patrol/ReviewQueueTable";
import {
  EmptyState,
  PageSkeleton,
  RetryErrorBox,
} from "@/components/patrol/ui";
import { usePanelScope } from "@/components/system/PanelScopeProvider";
import { loadOrgFormDefinitions } from "@/services/form-definition-cache";
import type {
  OversightMapResult,
  OversightRow,
} from "@/services/report-sources";
import { getPatrolErrorMessage } from "@/utils/api-response";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { reportDetailHref } from "@/utils/report-routes";
import { shapeToGeoJsonPolygon, type MapShape } from "@/utils/review-map-geo";
import {
  parseReviewCenterSearch,
  REVIEW_CENTER_PAGE_SIZE,
  toOversightFilters,
  toReviewCenterQuery,
  type ReviewCenterFilters,
  type ReviewCenterMode,
} from "@/utils/review-queue";

const MODE_COPY: Record<
  ReviewCenterMode,
  { title: string; description: string }
> = {
  queue: {
    title: "صف بررسی گزارش‌ها",
    description: "گزارش‌های ارسال‌شده، در حال بررسی و برگشتی برای اصلاح.",
  },
  archive: {
    title: "بایگانی گزارش‌ها",
    description: "گزارش‌های تأییدشده و تکمیل‌شده.",
  },
  map: {
    title: "نقشه تصادفات",
    description: "موقعیت تصادفات تأییدشده و تکمیل‌شده روی نقشه.",
  },
};

export function ReviewCenterView({ mode }: { mode: ReviewCenterMode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { orgId } = usePanelScope();

  const rawQuery = searchParams.toString();
  const filters = useMemo(
    () => parseReviewCenterSearch(rawQuery, mode),
    [rawQuery, mode],
  );
  const [shape, setShape] = useState<MapShape | null>(null);
  const geometryFilter = useMemo(
    () => shapeToGeoJsonPolygon(shape) ?? undefined,
    [shape],
  );
  const oversightFilters = useMemo(
    () => toOversightFilters(filters, mode, orgId, geometryFilter),
    [filters, mode, orgId, geometryFilter],
  );

  const [rows, setRows] = useState<OversightRow[]>([]);
  const [total, setTotal] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [map, setMap] = useState<OversightMapResult | undefined>(undefined);
  const [forms, setForms] = useState<
    Array<{ groupKey: string; title: string; icon?: string }>
  >([]);
  const [formsError, setFormsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const mapSectionRef = useRef<HTMLDivElement>(null);

  const replaceQuery = useCallback(
    (next: ReviewCenterFilters) => {
      const query = toReviewCenterQuery(next, mode);
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [mode, pathname, router],
  );

  const applyFilters = useCallback(
    (next: ReviewCenterFilters) => {
      replaceQuery({ ...next, page: 1 });
    },
    [replaceQuery],
  );

  const resetFilters = useCallback(() => {
    setShape(null);
    replaceQuery({ page: 1 });
  }, [replaceQuery]);

  const changeShape = useCallback(
    (next: MapShape | null) => {
      setShape(next);
      if (filters.page > 1) {
        replaceQuery({ ...filters, page: 1 });
      }
    },
    [filters, replaceQuery],
  );

  useEffect(() => {
    setSelectedId(undefined);
  }, [rawQuery, mode]);

  useEffect(() => {
    setSelectedId((current) => {
      if (!current) return current;
      const inRows = rows.some((row) => row._id === current);
      const inPoints = map?.points.some((point) => point._id === current);
      return inRows || inPoints ? current : undefined;
    });
  }, [rows, map]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    void fetchOversightList(oversightFilters)
      .then((result) => {
        if (cancelled) return;
        setRows(result.rows);
        setTotal(result.total);
        setStatusCounts(result.statusCounts);
        setMap(result.map);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setRows([]);
        setTotal(0);
        setStatusCounts({});
        setMap(undefined);
        setError(getPatrolErrorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [oversightFilters, reloadToken]);

  useEffect(() => {
    let cancelled = false;
    if (!orgId) {
      setForms([]);
      setFormsError(false);
      return;
    }

    void loadOrgFormDefinitions(orgId).then(({ definitions, failed }) => {
      if (cancelled) return;
      setForms(
        definitions.map((form) => ({
          groupKey: form._id,
          title: form.name ?? form._id,
          icon: form.icon,
        })),
      );
      setFormsError(failed);
    });

    return () => {
      cancelled = true;
    };
  }, [orgId]);

  const selectRow = useCallback((id: string) => {
    setSelectedId(id);
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>(`[data-row-id="${id}"]`),
      );
      const target =
        candidates.find((node) => node.offsetParent !== null) ??
        candidates[0];
      target?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }, []);

  const selectMarker = useCallback((id: string) => {
    setSelectedId(id);
    const node = mapSectionRef.current;
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "nearest" });
    node.focus({ preventScroll: true });
  }, []);

  const openRow = useCallback(
    (row: OversightRow) => {
      router.push(
        reportDetailHref(patrolManagerRoutes.root(), row._id, row.source),
      );
    },
    [router],
  );

  const openById = useCallback(
    (id: string) => {
      const row = rows.find((item) => item._id === id);
      const point = map?.points.find((item) => item._id === id);
      const source = row?.source ?? point?.source ?? "accident";
      router.push(reportDetailHref(patrolManagerRoutes.root(), id, source));
    },
    [map?.points, router, rows],
  );

  const page = filters.page;
  const totalPages = Math.max(1, Math.ceil(total / REVIEW_CENTER_PAGE_SIZE));
  const copy = MODE_COPY[mode];

  const goToPage = (nextPage: number) => {
    const bounded = Math.min(totalPages, Math.max(1, nextPage));
    replaceQuery({ ...filters, page: bounded });
  };

  const mapPoints = map?.points ?? [];

  return (
    <div>
      <header className="mb-5">
        <p className="text-sm text-brand-fg">مرکز بررسی گشت</p>
        <h1 className="mt-1 text-2xl font-bold text-fg">{copy.title}</h1>
        <p className="mt-2 text-sm text-fg-faint">{copy.description}</p>
      </header>

      <ReviewQueueFilters
        mode={mode}
        value={filters}
        counts={statusCounts}
        forms={forms}
        loading={loading}
        onChange={applyFilters}
        onReset={resetFilters}
        formsError={formsError}
        onShapeReset={() => setShape(null)}
        shapeActive={shape !== null}
      />

      {error ? (
        <RetryErrorBox
          message={error}
          onRetry={() => setReloadToken((token) => token + 1)}
        />
      ) : loading ? (
        <PageSkeleton blocks={[160, 320]} />
      ) : mode === "map" ? (
        <div ref={mapSectionRef} tabIndex={-1} className="focus:outline-none">
          <ReviewMapPanel
            mode={mode}
            rows={rows}
            points={mapPoints}
            map={map}
            total={total}
            shape={shape}
            onShapeChange={changeShape}
            selectedId={selectedId}
            onSelect={selectMarker}
            onOpen={openById}
            loading={loading}
          />
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="min-w-0">
            {rows.length === 0 ? (
              <EmptyState message="گزارشی با این فیلتر یافت نشد." />
            ) : (
              <ReviewQueueTable
                rows={rows}
                selectedId={selectedId}
                onSelect={selectRow}
                onOpen={openRow}
              />
            )}

            {total > 0 && (
              <nav
                aria-label="صفحه‌بندی گزارش‌ها"
                className="mt-5 flex flex-wrap items-center justify-between gap-3"
              >
                <Button
                  variant="neutral"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => goToPage(page - 1)}
                >
                  قبلی
                </Button>
                <p className="text-xs text-fg-muted">
                  صفحه {page.toLocaleString("fa-IR")} از{" "}
                  {totalPages.toLocaleString("fa-IR")} ·{" "}
                  {total.toLocaleString("fa-IR")} گزارش
                </p>
                <Button
                  variant="neutral"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => goToPage(page + 1)}
                >
                  بعدی
                </Button>
              </nav>
            )}
          </div>

          <aside className="min-w-0 lg:sticky lg:top-5 lg:self-start">
            <div
              ref={mapSectionRef}
              tabIndex={-1}
              className="focus:outline-none"
            >
              <ReviewMapPanel
                mode={mode}
                rows={rows}
                points={mapPoints}
                map={map}
                total={total}
                shape={shape}
                onShapeChange={changeShape}
                selectedId={selectedId}
                onSelect={selectMarker}
                onOpen={openById}
                loading={loading}
              />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
