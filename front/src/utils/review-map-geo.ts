export const TILE_SIZE = 256;
export const MIN_ZOOM = 5;
export const MAX_ZOOM = 19;
export const CLUSTER_DISTANCE = 31;
export const CLUSTER_ZOOM_STEP = 1.5;
export const MAX_MERCATOR_LAT = 85.05112878;
export const CIRCLE_SEGMENTS = 32;
export const FALLBACK_CENTER = { lat: 32.4279, lng: 53.688 };

export type WorldPoint = { x: number; y: number };
export type LatLng = { lat: number; lng: number };

export type MapShape =
  | { type: "rectangle"; minX: number; minY: number; maxX: number; maxY: number }
  | { type: "circle"; x: number; y: number; radius: number }
  | { type: "polygon"; points: WorldPoint[] };

export type MapDraft =
  | { type: "polygon"; points: WorldPoint[] }
  | { type: "rectangle"; start: WorldPoint; current: WorldPoint }
  | { type: "circle"; center: WorldPoint; current: WorldPoint }
  | null;

export type MapPointLocation = {
  type?: string;
  coordinates?: unknown;
};

export type OversightGeometry = {
  type: "Polygon";
  coordinates: number[][][];
};

export type MarkerGroup<T> = {
  key: string;
  markers: T[];
  x: number;
  y: number;
  lat: number;
  lng: number;
};

export type PinTone = "unapproved" | "damage" | "crash" | "defect";

export type PinTonePoint = {
  review_status?: string;
  source?: string;
  has_facility_damage?: boolean;
};

const clampLatitude = (lat: number): number =>
  Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));

export const wrapDelta = (dx: number): number =>
  ((dx + 0.5) % 1 + 1) % 1 - 0.5;

const wrapLongitude = (value: number): number =>
  ((value + 180) % 360 + 360) % 360 - 180;

/**
 * Normalised Web Mercator in `[0, 1]`. Latitude is clamped to the Mercator
 * limit so the poles cannot produce infinite pixel coordinates.
 */
export const project = (lat: number, lng: number): WorldPoint => {
  const sin = Math.sin(clampLatitude(lat) * Math.PI / 180);
  return {
    x: (lng + 180) / 360,
    y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI),
  };
};

export const unproject = ({ x, y }: WorldPoint): LatLng => {
  const lng = wrapLongitude(x * 360 - 180);
  const n = Math.PI * (1 - 2 * y);
  const lat = (2 * Math.atan(Math.exp(n)) - Math.PI / 2) * 180 / Math.PI;
  return { lat, lng };
};

export const roundCoordinate = (value: number): number =>
  Number(value.toFixed(6));

export const validCoordinates = (
  location: MapPointLocation | undefined,
): boolean => {
  if (!location || location.type !== "Point") return false;
  const coordinates = location.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return false;
  const [lng, lat] = coordinates;
  return (
    typeof lng === "number" &&
    typeof lat === "number" &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
};

export const pointLatLng = (
  location: MapPointLocation | undefined,
): LatLng | null => {
  if (!validCoordinates(location)) return null;
  const coordinates = location!.coordinates as number[];
  return { lat: coordinates[1], lng: coordinates[0] };
};

export const draftToShape = (draft: MapDraft): MapShape | null => {
  if (!draft) return null;
  if (draft.type === "polygon") {
    if (!draft.points || draft.points.length < 3) return null;
    return {
      type: "polygon",
      points: draft.points.map((point) => ({ x: point.x, y: point.y })),
    };
  }
  if (draft.type === "rectangle") {
    return {
      type: "rectangle",
      minX: Math.min(draft.start.x, draft.current.x),
      minY: Math.min(draft.start.y, draft.current.y),
      maxX: Math.max(draft.start.x, draft.current.x),
      maxY: Math.max(draft.start.y, draft.current.y),
    };
  }
  return {
    type: "circle",
    x: draft.center.x,
    y: draft.center.y,
    radius: Math.hypot(
      draft.current.x - draft.center.x,
      draft.current.y - draft.center.y,
    ),
  };
};

export const shapeContains = (shape: MapShape, point: WorldPoint): boolean => {
  if (shape.type === "rectangle") {
    return (
      point.x >= shape.minX &&
      point.x <= shape.maxX &&
      point.y >= shape.minY &&
      point.y <= shape.maxY
    );
  }
  if (shape.type === "circle") {
    return Math.hypot(point.x - shape.x, point.y - shape.y) <= shape.radius;
  }
  let inside = false;
  const points = shape.points;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x;
    const yi = points[i].y;
    const xj = points[j].x;
    const yj = points[j].y;
    const intersects = (yi > point.y) !== (yj > point.y) &&
      point.x <
        ((xj - xi) * (point.y - yi)) / ((yj - yi) || Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
};

const ringFromWorldPoints = (points: WorldPoint[]): number[][] => {
  const ring = points.map((point) => {
    const { lat, lng } = unproject(point);
    return [lng, lat];
  });
  ring.push([ring[0][0], ring[0][1]]);
  return ring;
};

export const shapeToGeoJsonPolygon = (
  shape: MapShape | null | undefined,
): OversightGeometry | null => {
  if (!shape) return null;
  if (shape.type === "rectangle") {
    const ring = ringFromWorldPoints([
      { x: shape.minX, y: shape.minY },
      { x: shape.maxX, y: shape.minY },
      { x: shape.maxX, y: shape.maxY },
      { x: shape.minX, y: shape.maxY },
    ]);
    return { type: "Polygon", coordinates: [ring] };
  }
  if (shape.type === "circle") {
    const points: WorldPoint[] = [];
    for (let index = 0; index < CIRCLE_SEGMENTS; index++) {
      const angle = (index / CIRCLE_SEGMENTS) * Math.PI * 2;
      points.push({
        x: shape.x + Math.cos(angle) * shape.radius,
        y: shape.y + Math.sin(angle) * shape.radius,
      });
    }
    const ring = ringFromWorldPoints(points);
    return { type: "Polygon", coordinates: [ring] };
  }
  if (!shape.points || shape.points.length < 3) return null;
  const ring = ringFromWorldPoints(shape.points);
  return { type: "Polygon", coordinates: [ring] };
};

export const groupMarkers = <
  T extends { id: string; lat: number; lng: number },
>(
  points: T[],
  zoom: number,
): MarkerGroup<T>[] => {
  if (points.length === 0) return [];
  const scale = TILE_SIZE * 2 ** zoom;
  const first = project(points[0].lat, points[0].lng);
  const local = points.map((point) => {
    const world = project(point.lat, point.lng);
    return {
      point,
      dx: wrapDelta(world.x - first.x) * scale,
      dy: (world.y - first.y) * scale,
    };
  });

  const groups: Array<{
    members: typeof local;
  }> = [];

  for (const item of local) {
    let joined = false;
    for (const group of groups) {
      const fits = group.members.every((member) =>
        Math.hypot(item.dx - member.dx, item.dy - member.dy) <=
          CLUSTER_DISTANCE
      );
      if (fits) {
        group.members.push(item);
        joined = true;
        break;
      }
    }
    if (!joined) groups.push({ members: [item] });
  }

  const mean = (values: number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

  return groups.map((group, index) => ({
    key: `${group.members[0].point.id}:${index}`,
    markers: group.members.map((member) => member.point),
    x: mean(group.members.map((member) => member.dx)),
    y: mean(group.members.map((member) => member.dy)),
    lat: mean(group.members.map((member) => member.point.lat)),
    lng: mean(group.members.map((member) => member.point.lng)),
  }));
};

export const canZoomSeparate = <
  T extends { id: string; lat: number; lng: number },
>(
  group: MarkerGroup<T>,
  zoom: number,
): boolean => {
  const nextZoom = Math.min(MAX_ZOOM, zoom + CLUSTER_ZOOM_STEP);
  if (!(nextZoom > zoom) || group.markers.length < 2) return false;
  const scale = TILE_SIZE * 2 ** nextZoom;
  const first = project(group.markers[0].lat, group.markers[0].lng);
  const positions = group.markers.map((marker) => {
    const world = project(marker.lat, marker.lng);
    return {
      x: wrapDelta(world.x - first.x) * scale,
      y: (world.y - first.y) * scale,
    };
  });
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      if (
        Math.hypot(
          positions[i].x - positions[j].x,
          positions[i].y - positions[j].y,
        ) <= CLUSTER_DISTANCE
      ) {
        return false;
      }
    }
  }
  return true;
};

export const pinTone = (point: PinTonePoint): PinTone => {
  if (
    point.review_status !== "approved" &&
    point.review_status !== "completed"
  ) {
    return "unapproved";
  }
  if (point.source !== "accident") return "defect";
  return point.has_facility_damage ? "damage" : "crash";
};

const PIN_COLORS: Record<PinTone, string> = {
  unapproved: "#687b8c",
  damage: "#c53f56",
  crash: "#c46b2d",
  defect: "#ab790c",
};

export const pinColor = (tone: PinTone): string => PIN_COLORS[tone];

export const boundsForPoints = (
  points: LatLng[],
): { center: LatLng; zoom: number } => {
  if (points.length === 0) {
    return { center: { ...FALLBACK_CENTER }, zoom: MIN_ZOOM };
  }
  if (points.length === 1) {
    return {
      center: { lat: points[0].lat, lng: points[0].lng },
      zoom: 14,
    };
  }
  const origin = project(points[0].lat, points[0].lng);
  let minX = 0;
  let maxX = 0;
  let minY = 0;
  let maxY = 0;
  for (const point of points) {
    const world = project(point.lat, point.lng);
    const dx = wrapDelta(world.x - origin.x);
    const dy = world.y - origin.y;
    minX = Math.min(minX, dx);
    maxX = Math.max(maxX, dx);
    minY = Math.min(minY, dy);
    maxY = Math.max(maxY, dy);
  }
  const center = unproject({
    x: origin.x + (minX + maxX) / 2,
    y: origin.y + (minY + maxY) / 2,
  });
  const span = Math.max(maxX - minX, maxY - minY, 1e-9);
  const zoom = Math.max(
    MIN_ZOOM,
    Math.min(MAX_ZOOM, Math.floor(Math.log2(1 / span))),
  );
  return { center, zoom };
};
