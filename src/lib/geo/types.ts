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

export type Bounds = [[number, number], [number, number]];

/** 지도에 그려지는 영역 공통 정보 */
interface AreaShape {
  id: string;
  name: string;
  parentName: string | null;
  /** 투영된 SVG path */
  path: string;
  /** 투영 좌표계에서의 [[x0, y0], [x1, y1]] */
  bounds: Bounds;
  /** 투영 좌표계에서의 중심점 */
  centroid: [number, number];
}

export interface RegionShape extends Region, AreaShape {
  kind: "region";
  feature: Feature<RegionGeometry>;
  /** 줌 아웃 시 함께 묶여 보이는 그룹 (예: 서울특별시, 수원시) */
  groupId: string | null;
  /** 경위도 중심점 [경도, 위도]. 지역 간 거리 계산에 쓴다. */
  center: [number, number];
}

/**
 * 여러 시/군/구를 묶은 영역.
 * 줌 아웃 상태에서는 그룹 하나로 표시되고, 줌 인 하면 구성 지역으로 나뉜다.
 */
export interface RegionGroupShape extends AreaShape {
  kind: "group";
  code: string;
  memberIds: string[];
}

export type MapArea = RegionShape | RegionGroupShape;

export interface Level1Area {
  id: string;
  name: string;
  bounds: Bounds;
}

export interface CountryMap {
  countryCode: string;
  width: number;
  height: number;
  regions: RegionShape[];
  groups: RegionGroupShape[];
  level1: Level1Area[];
  /** 시/도 경계선 */
  level1Borders: string;
  /** 국가 외곽선 */
  outline: string;
}

export function regionId(countryCode: string, code: string) {
  return `${countryCode}-${code}`;
}
