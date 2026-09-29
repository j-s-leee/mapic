import { geoPath, geoTransform } from "d3-geo";
import type { Feature, FeatureCollection } from "geojson";
import { feature, mesh } from "topojson-client";
import type {
  GeometryCollection,
  GeometryObject,
  Topology,
} from "topojson-specification";
import type { CountryConfig } from "./countries";
import {
  regionId,
  type CountryMap,
  type RegionGeometry,
  type RegionShape,
} from "./types";

interface RegionProperties {
  code: string;
  name: string;
}

const MAP_WIDTH = 1000;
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

  const { projection, width, height } = createProjection(
    collection,
    country.referenceLatitude,
  );
  const path = geoPath(projection);

  const regions: RegionShape[] = collection.features.map((f) => {
    const { code, name } = f.properties;
    const level1Code = country.level1CodeOf(code);
    return {
      id: regionId(country.code, code),
      countryCode: country.code,
      code,
      name: country.displayName?.(name) ?? name,
      level: "level2",
      parentId: regionId(country.code, level1Code),
      parentName: country.level1Names[level1Code] ?? null,
      feature: f as Feature<RegionGeometry>,
      path: path(f) ?? "",
      bounds: path.bounds(f),
      centroid: path.centroid(f),
    };
  });

  const level1Of = (g: GeometryObject) =>
    country.level1CodeOf((g.properties as RegionProperties | undefined)?.code ?? "");
  const level1Borders =
    path(mesh(topology, object, (a, b) => a !== b && level1Of(a) !== level1Of(b))) ?? "";
  const outline = path(mesh(topology, object, (a, b) => a === b)) ?? "";

  return {
    countryCode: country.code,
    width,
    height,
    regions,
    level1Borders,
    outline,
  };
}
