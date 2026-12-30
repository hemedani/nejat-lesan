"use client";

import dynamic from "next/dynamic";
import type { LatLng, MapShape } from "@/utils/review-map-geo";
import type {
  MapKeys,
  MapLayerId,
  MapLayerStatusPhase,
} from "@/utils/review-map-layers";

const ReviewMapClient = dynamic(() => import("./ReviewMapClient"), {
  ssr: false,
});

export type ReviewMapPoint = {
  id: string;
  lat: number;
  lng: number;
  report_id?: string;
  serial?: number;
  group_title?: string;
  type?: { _id?: string; name?: string };
  review_status?: string;
  source?: string;
  has_facility_damage?: boolean;
};

export type ReviewMapProps = {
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
  /** Draw the rounded frame around the map. Off when the parent supplies its own card. */
  framed?: boolean;
};

export function ReviewMap({
  heightClass = "h-[520px]",
  framed = true,
  ...props
}: ReviewMapProps) {
  return (
    <div
      className={`${heightClass} relative overflow-hidden ${
        framed ? "rounded-xl border border-line" : ""
      }`}
    >
      <ReviewMapClient {...props} />
    </div>
  );
}
