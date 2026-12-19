import { geoPath, geoTransform } from "d3-geo";
import type { Feature, FeatureCollection } from "geojson";
import { feature, merge, mesh } from "topojson-client";
import { presimplify, simplify } from "topojson-simplify";
import type {
  GeometryCollection,
  GeometryObject,
  Topology,
} from "topojson-specification";
import type { CountryConfig } from "./countries";
import {
  regionId,
  type Bounds,
  type CountryMap,
  type Level1Area,
  type RegionGeometry,
  type RegionGroupShape,
  type RegionShape,
} from "./types";

interface RegionProperties {
  code: string;
  name: string;
}

const MAP_WIDTH = 1000;
/**
 * 지도에 그릴 경계의 단순화 정도 (Visvalingam, 경위도 기준 삼각형 넓이 °²).
 * 원본 약 5.5만 점을 약 3.5만 점으로 줄여 줌·이동할 때 그리는 부담을 덜어준다.
 * 경계를 공유하는 지역끼리는 함께 단순화되어 틈이 생기지 않는다.
 * 현재 위치로 지역을 찾을 때는 원본 경계를 쓴다.
 */
const SIMPLIFY_MIN_WEIGHT = 4e-6;
/** 경로 좌표 소수 자릿수. 최대로 확대해도 화면에서 1px 미만의 오차. */
const PATH_DIGITS = 2;
const PADDING = 24;

/**
 * 평면 투영.
 * 행정구역 수준의 좁은 영역이므로 구면 투영 대신 기준 위도의 cos 값으로 경도를 보정한
 * 등장방형 투영을 사용한다. 평면 연산이라 GeoJSON ring 의 winding 방향에 영향받지 않는다.
 */
function createProjection(
  collection: FeatureCollection<RegionGeometry>,
  referenceLatitude: number,
) {
  const k = Math.cos((referenceLatitude * Math.PI) / 180);
  const raw = geoTransform({
    point(x, y) {
      this.stream.point(x * k, -y);
    },
  });
  const [[x0, y0], [x1, y1]] = geoPath(raw).bounds(collection);
  const scale = (MAP_WIDTH - PADDING * 2) / (x1 - x0);
  const height = Math.ceil((y1 - y0) * scale + PADDING * 2);
  const projection = geoTransform({
    point(x, y) {
      this.stream.point(
        (x * k - x0) * scale + PADDING,
        (-y - y0) * scale + PADDING,
      );
    },
  });
  return { projection, width: MAP_WIDTH, height };
}

/**
 * 경위도 중심점. 폴리곤 바깥 고리들의 면적 가중 평면 중심을 쓴다.
 * 시/군/구 크기에서는 구면 오차가 무시할 만하고, ring 방향에 영향받지 않는다.
 */
export function geoCenter(geometry: RegionGeometry): [number, number] {
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  let total = 0;
  let cx = 0;
  let cy = 0;
  for (const [ring] of polygons) {
    let a = 0;
    let rx = 0;
    let ry = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      const cross = xj * yi - xi * yj;
      a += cross;
      rx += (xi + xj) * cross;
      ry += (yi + yj) * cross;
    }
    if (a === 0) continue;
    // ring 방향과 무관하도록 고리별 중심을 절대 면적으로 가중한다.
    const weight = Math.abs(a);
    cx += (rx / (3 * a)) * weight;
    cy += (ry / (3 * a)) * weight;
    total += weight;
  }
  if (total === 0) {
    const [x, y] = polygons[0][0][0];
    return [x, y];
  }
  return [cx / total, cy / total];
}

export async function loadCountryMap(
  country: CountryConfig,
): Promise<CountryMap> {
  const res = await fetch(country.topoUrl);
  if (!res.ok) throw new Error(`지도 데이터를 불러오지 못했습니다 (${res.status})`);
  const topology = (await res.json()) as Topology;
  return buildCountryMap(country, topology);
}

export function buildCountryMap(
  country: CountryConfig,
  topology: Topology,
): CountryMap {
  const object = topology.objects[country.topoObject] as GeometryCollection<
    RegionProperties
  >;
  const collection = feature(topology, object) as FeatureCollection<
    RegionGeometry,
    RegionProperties
  >;
  // 화면에 그릴 경로용 단순화 지오메트리. 객체·지역 순서는 원본과 같다.
  const drawTopology = simplify(
    presimplify(topology as Parameters<typeof presimplify>[0]),
    SIMPLIFY_MIN_WEIGHT,
  ) as Topology;
  const drawObject = drawTopology.objects[country.topoObject] as GeometryCollection<
    RegionProperties
  >;
  const drawFeatures = (
    feature(drawTopology, drawObject) as FeatureCollection<RegionGeometry, RegionProperties>
  ).features;

  const { projection, width, height } = createProjection(
    collection,
    country.referenceLatitude,
  );
  const path = geoPath(projection).digits(PATH_DIGITS);

  const groupInfo = new Map<string, { code: string; name: string; level1Code: string }>();

  const regions: RegionShape[] = collection.features.map((f, i) => {
    const shape = drawFeatures[i];
    const { code, name } = f.properties;
    const level1Code = country.level1CodeOf(code);
    const group = country.groupOf?.(code, name) ?? null;
    const groupId = group ? regionId(country.code, group.code) : null;
    if (group && groupId) groupInfo.set(groupId, { ...group, level1Code });
    return {
      kind: "region",
      id: regionId(country.code, code),
      countryCode: country.code,
      code,
      name: country.displayName?.(name) ?? name,
      level: "level2",
      parentId: regionId(country.code, level1Code),
      parentName: country.level1Names[level1Code] ?? null,
      feature: f as Feature<RegionGeometry>,
      path: path(shape) ?? "",
      bounds: path.bounds(shape),
      centroid: path.centroid(shape),
      groupId,
      center: geoCenter(f.geometry),
    };
  });

  // 그룹: 구성 지역의 geometry 를 합쳐 하나의 영역으로 만든다.
  const geometryById = new Map(
    drawObject.geometries.map((g) => [
      regionId(country.code, (g.properties as RegionProperties).code),
      g,
    ]),
  );
  const groups: RegionGroupShape[] = [...groupInfo].map(([id, info]) => {
    const members = regions.filter((r) => r.groupId === id);
    const merged = merge(
      drawTopology,
      members.map((m) => geometryById.get(m.id)!) as Parameters<typeof merge>[1],
    );
    const isLevel1 = info.code === info.level1Code;
    return {
      kind: "group",
      id,
      code: info.code,
      name: info.name,
      parentName: isLevel1 ? null : (country.level1Names[info.level1Code] ?? null),
      memberIds: members.map((m) => m.id),
      path: path(merged) ?? "",
      bounds: path.bounds(merged),
      centroid: path.centroid(merged),
    };
  });

  const level1Bounds = new Map<string, Bounds>();
  for (const r of regions) {
    const key = r.parentId ?? "";
    const b = level1Bounds.get(key);
    const [[x0, y0], [x1, y1]] = r.bounds;
    level1Bounds.set(
      key,
      b
        ? [
            [Math.min(b[0][0], x0), Math.min(b[0][1], y0)],
            [Math.max(b[1][0], x1), Math.max(b[1][1], y1)],
          ]
        : r.bounds,
    );
  }
  const level1: Level1Area[] = [...level1Bounds]
    .map(([id, bounds]) => ({
      id,
      name: regions.find((r) => r.parentId === id)?.parentName ?? id,
      bounds,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

  const level1Of = (g: GeometryObject) =>
    country.level1CodeOf((g.properties as RegionProperties | undefined)?.code ?? "");
  const level1Borders =
    path(
      mesh(drawTopology, drawObject, (a, b) => a !== b && level1Of(a) !== level1Of(b)),
    ) ?? "";
  const outline = path(mesh(drawTopology, drawObject, (a, b) => a === b)) ?? "";

  return {
    countryCode: country.code,
    width,
    height,
    regions,
    groups,
    level1,
    level1Borders,
    outline,
  };
}
