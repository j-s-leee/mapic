/**
 * 국가별 지도 설정.
 *
 * 서비스 구조가 대한민국에 종속되지 않도록 Country → Level 1 → Level 2 계층을
 * 설정 객체로 표현한다. 새 국가를 추가할 때는 TopoJSON 을 public/geo 에 넣고
 * 여기에 설정을 하나 더 추가하면 된다.
 */
export interface CountryConfig {
  /** ISO 3166-1 alpha-2 */
  code: string;
  name: string;
  /** public 경로 기준 TopoJSON 파일 */
  topoUrl: string;
  /** TopoJSON 안의 object 이름 */
  topoObject: string;
  /** 행정구역 단계 이름 (예: 시/도, 시/군/구) */
  levelNames: { level1: string; level2: string };
  /** Level 2 코드 → Level 1 코드 */
  level1CodeOf: (level2Code: string) => string;
  /** 원본 데이터의 지역 이름을 표시용으로 정리 */
  displayName?: (name: string) => string;
  /** Level 1 코드 → 이름 */
  level1Names: Record<string, string>;
  /** 평면 투영 시 경도 방향 보정에 사용할 기준 위도 */
  referenceLatitude: number;
}

export const KOREA: CountryConfig = {
  code: "KR",
  name: "대한민국",
  topoUrl: "/geo/kr-sigungu.topo.json",
  topoObject: "skorea_municipalities_2018_geo",
  levelNames: { level1: "시/도", level2: "시/군/구" },
  // KOSTAT 2018 시군구 코드: 앞 두 자리가 시/도
  level1CodeOf: (code) => code.slice(0, 2),
  // 일반구가 있는 시는 "수원시장안구" 처럼 붙어 있으므로 "수원시 장안구" 로 띄운다.
  displayName: (name) => name.replace(/^(\S+?시)(\S+구)$/, "$1 $2"),
  level1Names: {
    "11": "서울특별시",
    "21": "부산광역시",
    "22": "대구광역시",
    "23": "인천광역시",
    "24": "광주광역시",
    "25": "대전광역시",
    "26": "울산광역시",
    "29": "세종특별자치시",
    "31": "경기도",
    "32": "강원도",
    "33": "충청북도",
    "34": "충청남도",
    "35": "전라북도",
    "36": "전라남도",
    "37": "경상북도",
    "38": "경상남도",
    "39": "제주특별자치도",
  },
  referenceLatitude: 36.5,
};

export const COUNTRIES: Record<string, CountryConfig> = {
  [KOREA.code]: KOREA,
};

export const DEFAULT_COUNTRY = KOREA;
