import assert from "node:assert/strict";

import {
  boundsForPoints,
  canZoomSeparate,
  CIRCLE_SEGMENTS,
  CLUSTER_DISTANCE,
  CLUSTER_ZOOM_STEP,
  draftToShape,
  FALLBACK_CENTER,
  groupMarkers,
  MAX_MERCATOR_LAT,
  MAX_ZOOM,
  MIN_ZOOM,
  pinColor,
  pinTone,
  project,
  roundCoordinate,
  shapeContains,
  shapeToGeoJsonPolygon,
  TILE_SIZE,
  unproject,
  validCoordinates,
  wrapDelta,
} from "./review-map-geo.js";
import {
  getMapKeys,
  GOOGLE_SATELLITE_DEPLOYMENT,
  layerAvailability,
  MAP_LAYER_SETTINGS_COPY,
  layerStatusMessage,
  REVIEW_MAP_LAYERS,
  setMapKeys,
  tileUrl,
} from "./review-map-layers.js";

const freshLayers = await import("./review-map-layers.js?fresh=1");

let pass = 0;
const run = (label, fn) => {
  try {
    fn();
    pass++;
  } catch (error) {
    console.error(`FAIL: ${label}`);
    console.error(error.message);
    process.exitCode = 1;
  }
};
const close = (actual, expected, eps = 1e-9) => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${actual} is not within ${eps} of ${expected}`,
  );
};

run("constants", () => {
  assert.equal(TILE_SIZE, 256);
  assert.equal(MIN_ZOOM, 5);
  assert.equal(MAX_ZOOM, 19);
  assert.equal(CLUSTER_DISTANCE, 31);
  assert.equal(CLUSTER_ZOOM_STEP, 1.5);
  assert.equal(MAX_MERCATOR_LAT, 85.05112878);
  assert.equal(CIRCLE_SEGMENTS, 32);
  assert.deepEqual(FALLBACK_CENTER, { lat: 32.4279, lng: 53.688 });
});

run("web mercator projection", () => {
  assert.deepEqual(project(0, 0), { x: 0.5, y: 0.5 });
  assert.equal(project(90, 0).y, project(MAX_MERCATOR_LAT, 0).y);
  assert.equal(project(0, 180).x, 1);
  for (const [lat, lng] of [[35, 51], [0, 0], [-33, 151], [60.5, -120.25]]) {
    const round = unproject(project(lat, lng));
    close(round.lat, lat);
    close(round.lng, lng);
  }
});

run("wrapDelta", () => {
  close(wrapDelta(0.6), -0.4);
  close(wrapDelta(-0.6), 0.4);
  assert.equal(wrapDelta(0), 0);
});

run("coordinate rounding and validation", () => {
  assert.equal(roundCoordinate(35.12345678), 35.123457);
  assert.equal(validCoordinates({ type: "Point", coordinates: [51, 35] }), true);
  assert.equal(validCoordinates({ type: "Point", coordinates: [181, 35] }), false);
  assert.equal(validCoordinates({ type: "Point", coordinates: [51, -91] }), false);
  assert.equal(validCoordinates({ type: "Point", coordinates: [NaN, 35] }), false);
  assert.equal(validCoordinates({ type: "Point", coordinates: [51] }), false);
  assert.equal(validCoordinates({ type: "LineString", coordinates: [51, 35] }), false);
  assert.equal(validCoordinates(undefined), false);
});

run("shapeContains rectangle inclusive", () => {
  const rect = { type: "rectangle", minX: 0.4, minY: 0.4, maxX: 0.6, maxY: 0.6 };
  assert.equal(shapeContains(rect, { x: 0.4, y: 0.4 }), true);
  assert.equal(shapeContains(rect, { x: 0.6, y: 0.5 }), true);
  assert.equal(shapeContains(rect, { x: 0.5, y: 0.6 }), true);
  assert.equal(shapeContains(rect, { x: 0.61, y: 0.5 }), false);
});

run("shapeContains circle euclidean", () => {
  const circle = { type: "circle", x: 0.5, y: 0.5, radius: 0.1 };
  assert.equal(shapeContains(circle, { x: 0.6, y: 0.5 }), true);
  assert.equal(shapeContains(circle, { x: 0.5707, y: 0.5707 }), true);
  assert.equal(shapeContains(circle, { x: 0.601, y: 0.5 }), false);
});

run("shapeContains polygon ray cast", () => {
  const poly = {
    type: "polygon",
    points: [
      { x: 0.4, y: 0.4 },
      { x: 0.6, y: 0.4 },
      { x: 0.6, y: 0.6 },
      { x: 0.4, y: 0.6 },
    ],
  };
  assert.equal(shapeContains(poly, { x: 0.5, y: 0.5 }), true);
  assert.equal(shapeContains(poly, { x: 0.7, y: 0.5 }), false);
  assert.doesNotThrow(() => shapeContains(poly, { x: 0.4, y: 0.5 }));
  assert.equal(shapeContains(poly, { x: 0.5, y: 0.400001 }), true);
  assert.equal(shapeContains(poly, { x: 0.5, y: 0.399999 }), false);
  assert.equal(shapeContains(poly, { x: 0.5, y: 0.600001 }), false);
  assert.equal(shapeContains(poly, { x: 0.5, y: 0.599999 }), true);
});

run("draftToShape rectangle", () => {
  const shape = draftToShape({
    type: "rectangle",
    start: { x: 0.6, y: 0.6 },
    current: { x: 0.4, y: 0.4 },
  });
  assert.deepEqual(shape, {
    type: "rectangle",
    minX: 0.4,
    minY: 0.4,
    maxX: 0.6,
    maxY: 0.6,
  });
  const geo = shapeToGeoJsonPolygon(shape);
  assert.equal(geo.type, "Polygon");
  assert.equal(geo.coordinates[0].length, 5);
  assert.deepEqual(geo.coordinates[0][0], geo.coordinates[0][4]);
  for (const [lng, lat] of geo.coordinates[0]) {
    assert.ok(Number.isFinite(lng) && lng >= -180 && lng <= 180);
    assert.ok(Number.isFinite(lat) && lat >= -90 && lat <= 90);
  }
});

run("draftToShape polygon and circle", () => {
  const shape = draftToShape({
    type: "polygon",
    points: [
      { x: 0.4, y: 0.4 },
      { x: 0.6, y: 0.4 },
      { x: 0.5, y: 0.6 },
    ],
  });
  const geo = shapeToGeoJsonPolygon(shape);
  assert.equal(geo.coordinates[0].length, 4);
  assert.deepEqual(geo.coordinates[0][0], geo.coordinates[0][3]);
  assert.equal(
    shapeToGeoJsonPolygon(
      draftToShape({
        type: "polygon",
        points: [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.4 }],
      }),
    ),
    null,
  );
  const circle = draftToShape({
    type: "circle",
    center: { x: 0.5, y: 0.5 },
    current: { x: 0.6, y: 0.5 },
  });
  assert.ok(Math.abs(circle.radius - 0.1) < 1e-12);
  const circleGeo = shapeToGeoJsonPolygon(circle);
  assert.equal(circleGeo.coordinates[0].length, CIRCLE_SEGMENTS + 1);
  assert.deepEqual(circleGeo.coordinates[0][0], circleGeo.coordinates[0][32]);
  for (const [lng, lat] of circleGeo.coordinates[0]) {
    assert.ok(Number.isFinite(lng) && lng >= -180 && lng <= 180);
    assert.ok(Number.isFinite(lat) && lat >= -90 && lat <= 90);
  }
  assert.equal(draftToShape(null), null);
});

run("groupMarkers all-member greedy clusters", () => {
  const pair = [
    { id: "a", lat: 35, lng: 51 },
    { id: "b", lat: 35, lng: 51.02 },
  ];
  const groups = groupMarkers(pair, 10);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].markers.length, 2);
  close(groups[0].lat, 35);
  close(groups[0].lng, 51.01);
  close(groups[0].x, 7.28, 0.5);
  close(groups[0].y, 0, 1e-9);

  const chain = [
    { id: "a", lat: 35, lng: 51 },
    { id: "b", lat: 35, lng: 51.03 },
    { id: "c", lat: 35, lng: 51.06 },
  ];
  const split = groupMarkers(chain, 10);
  assert.equal(split.length, 2);
  assert.deepEqual(split[0].markers.map((p) => p.id), ["a", "b"]);
  assert.deepEqual(split[1].markers.map((p) => p.id), ["c"]);
});

run("canZoomSeparate uses +1.5 rule", () => {
  const separatedPair = groupMarkers([
    { id: "a", lat: 35, lng: 51 },
    { id: "b", lat: 35, lng: 51.0165 },
  ], 10);
  assert.equal(separatedPair.length, 1);
  assert.equal(canZoomSeparate(separatedPair[0], 10), true);
  assert.equal(canZoomSeparate(separatedPair[0], MAX_ZOOM), false);

  const tight = groupMarkers([
    { id: "a", lat: 35, lng: 51 },
    { id: "b", lat: 35, lng: 51.0069 },
  ], 10);
  assert.equal(tight.length, 1);
  assert.equal(canZoomSeparate(tight[0], 10), false);
});

run("pin tones and colours", () => {
  assert.equal(pinTone({ review_status: "submitted" }), "unapproved");
  assert.equal(pinTone({ review_status: "under_review" }), "unapproved");
  assert.equal(
    pinTone({ review_status: "approved", source: "accident", has_facility_damage: true }),
    "damage",
  );
  assert.equal(
    pinTone({ review_status: "completed", source: "accident", has_facility_damage: false }),
    "crash",
  );
  assert.equal(
    pinTone({ review_status: "approved", source: "incident_report", has_facility_damage: true }),
    "defect",
  );
  assert.equal(pinColor("unapproved"), "#687b8c");
  assert.equal(pinColor("damage"), "#c53f56");
  assert.equal(pinColor("crash"), "#c46b2d");
  assert.equal(pinColor("defect"), "#ab790c");
});

run("boundsForPoints", () => {
  assert.deepEqual(boundsForPoints([]), {
    center: FALLBACK_CENTER,
    zoom: MIN_ZOOM,
  });
  const single = boundsForPoints([{ lat: 35, lng: 51 }]);
  assert.deepEqual(single.center, { lat: 35, lng: 51 });
  assert.equal(single.zoom, 14);
  const bounds = boundsForPoints([{ lat: 35, lng: 51 }, { lat: 36, lng: 52 }]);
  assert.ok(bounds.center.lat >= 35 && bounds.center.lat <= 36);
  assert.ok(bounds.center.lng >= 51 && bounds.center.lng <= 52);
  assert.ok(bounds.zoom >= MIN_ZOOM && bounds.zoom <= MAX_ZOOM);
});

run("map layers availability", () => {
  const labels = Object.fromEntries(REVIEW_MAP_LAYERS.map((l) => [l.id, l.label]));
  assert.deepEqual(labels, {
    osm: "OpenStreetMap (OSM)",
    mapir: "map.ir",
    google: "Google Earth · ماهواره‌ای",
  });
  const osm = REVIEW_MAP_LAYERS.find((l) => l.id === "osm");
  const mapir = REVIEW_MAP_LAYERS.find((l) => l.id === "mapir");
  assert.equal(
    osm.attribution,
    '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>',
  );
  assert.equal(
    mapir.attribution,
    '<a href="https://map.ir/" target="_blank" rel="noopener">© map.ir</a>',
  );
  assert.equal(GOOGLE_SATELLITE_DEPLOYMENT.authorized, false);
  assert.deepEqual(layerAvailability("osm", {}), { available: true });
  assert.deepEqual(layerAvailability("mapir", {}), {
    available: false,
    reason: "لایه map.ir به کلید دسترسی نیاز دارد.",
  });
  assert.deepEqual(layerAvailability("mapir", { mapir: "  " }), {
    available: false,
    reason: "لایه map.ir به کلید دسترسی نیاز دارد.",
  });
  assert.deepEqual(layerAvailability("mapir", { mapir: " key " }), {
    available: true,
  });
  assert.deepEqual(layerAvailability("google", { google: "key" }), {
    available: false,
    reason: "نمای ماهواره‌ای گوگل · نیازمند مجوز استقرار و کلید API",
  });
});

run("map tile URLs", () => {
  assert.equal(
    tileUrl("osm", {}),
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  );
  assert.equal(
    tileUrl("mapir", { mapir: "abc" }),
    "https://map.ir/shiveh/xyz/1.0.0/Shiveh:Shiveh@EPSG:3857@png/{z}/{x}/{y}.png?x-api-key=abc",
  );
  assert.equal(tileUrl("mapir", { mapir: "  abc  " }), tileUrl("mapir", { mapir: "abc" }));
  assert.equal(tileUrl("mapir", {}), null);
  assert.equal(tileUrl("google", { google: "x" }), null);
});

run("map keys stay in session memory", () => {
  assert.deepEqual(getMapKeys(), {});
  assert.deepEqual(freshLayers.getMapKeys(), {});
  setMapKeys({ mapir: "  k1  " });
  assert.equal(getMapKeys().mapir, "k1");
  setMapKeys({ google: " g1 " });
  assert.deepEqual(getMapKeys(), { mapir: "k1", google: "g1" });
  setMapKeys({ mapir: undefined });
  assert.equal(getMapKeys().mapir, undefined);
  assert.equal(getMapKeys().google, "g1");
  setMapKeys({ google: "" });
  assert.deepEqual(getMapKeys(), {});
  assert.deepEqual(freshLayers.getMapKeys(), {});
});

run("map layer status and settings copy", () => {
  assert.equal(layerStatusMessage("osm", "loading"), "در حال دریافت نقشه …");
  assert.equal(layerStatusMessage("mapir", "loading"), "در حال دریافت نقشه …");
  assert.equal(layerStatusMessage("osm", "ready"), "OSM فعال است");
  assert.equal(
    layerStatusMessage("osm", "partial"),
    "OSM فعال است · بخشی از کاشی‌ها هنوز دریافت نشده‌اند",
  );
  assert.equal(layerStatusMessage("mapir", "ready"), "map.ir فعال است");
  assert.equal(
    layerStatusMessage("mapir", "partial"),
    "map.ir فعال است · بخشی از کاشی‌ها هنوز دریافت نشده‌اند",
  );
  assert.equal(
    layerStatusMessage("osm", "error"),
    "دریافت کاشی‌های OSM موفق نبود.",
  );
  assert.equal(
    layerStatusMessage("mapir", "error"),
    "دریافت کاشی‌های map.ir موفق نبود.",
  );
  assert.equal(MAP_LAYER_SETTINGS_COPY.title, "تنظیمات سرویس‌های نقشه");
  assert.equal(
    MAP_LAYER_SETTINGS_COPY.note,
    "کلیدها در همین نشست استفاده می‌شوند. OSM برای نقشه آنلاین کلید نمی‌خواهد.",
  );
  assert.equal(MAP_LAYER_SETTINGS_COPY.mapirLabel, "کلید وب map.ir");
  assert.equal(
    MAP_LAYER_SETTINGS_COPY.googleLabel,
    "کلید Google Maps JavaScript API",
  );
  assert.equal(MAP_LAYER_SETTINGS_COPY.submit, "اعمال کلیدها");
  assert.equal(MAP_LAYER_SETTINGS_COPY.appliedToast, "تنظیمات نقشه اعمال شد.");
  assert.equal(
    MAP_LAYER_SETTINGS_COPY.googleNeedsAccess,
    "نیازمند دسترسی",
  );
});

console.log(`review-map-geo: ${pass} passed`);
if (process.exitCode) process.exit(process.exitCode);
