import type { Feature, MultiPolygon, Polygon } from "geojson";

export type RegionGeometry = Polygon | MultiPolygon;

/** DB 의 regions 테이블과 대응되는 지역 기본 정보 */
export interface Region {
  /** 국가 간에 유일한 ID (예: "KR-31050") */
  id: string;
  countryCode: string;
  /** 국가 내 행정구역 코드 (예: "31050") */
  code: string;
  name: string;
  level: "level1" | "level2";
  /** 상위 지역 ID (예: "KR-31") */
  parentId: string | null;
  parentName: string | null;
}

export interface RegionShape extends Region {
  feature: Feature<RegionGeometry>;
  /** 투영된 SVG path */
  path: string;
  /** 투영 좌표계에서의 [[x0, y0], [x1, y1]] */
  bounds: [[number, number], [number, number]];
  /** 투영 좌표계에서의 중심점 */
  centroid: [number, number];
}

export interface CountryMap {
  countryCode: string;
  width: number;
  height: number;
  regions: RegionShape[];
  /** 시/도 경계선 */
  level1Borders: string;
  /** 국가 외곽선 */
  outline: string;
}

export function regionId(countryCode: string, code: string) {
  return `${countryCode}-${code}`;
}
