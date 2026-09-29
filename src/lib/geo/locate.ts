import type { Position } from "geojson";
import type { Region, RegionGeometry } from "./types";

/** 평면 ray casting. ring 방향과 무관하게 even-odd 규칙으로 판정한다. */
function inRing(lon: number, lat: number, ring: Position[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function geometryContains(
  geometry: RegionGeometry,
  lon: number,
  lat: number,
) {
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some((rings) => {
    let inside = false;
    for (const ring of rings) if (inRing(lon, lat, ring)) inside = !inside;
    return inside;
  });
}

function squaredDistanceToGeometry(
  geometry: RegionGeometry,
  lon: number,
  lat: number,
) {
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  let best = Infinity;
  for (const rings of polygons)
    for (const ring of rings)
      for (const [x, y] of ring) {
        const d = (x - lon) ** 2 + (y - lat) ** 2;
        if (d < best) best = d;
      }
  return best;
}

/**
 * GPS 좌표로 지역을 판정한다.
 * 해안가 사진은 단순화된 경계 밖에 찍힐 수 있으므로, 어느 폴리곤에도 속하지 않으면
 * `toleranceDeg` 이내의 가장 가까운 지역을 반환한다.
 */
export function locateRegion<R extends Region & { feature: { geometry: RegionGeometry } }>(
  regions: R[],
  lon: number,
  lat: number,
  toleranceDeg = 0.05,
): R | null {
  for (const r of regions) {
    if (geometryContains(r.feature.geometry, lon, lat)) return r;
  }
  let nearest: R | null = null;
  let best = toleranceDeg ** 2;
  for (const r of regions) {
    const d = squaredDistanceToGeometry(r.feature.geometry, lon, lat);
    if (d < best) {
      best = d;
      nearest = r;
    }
  }
  return nearest;
}
