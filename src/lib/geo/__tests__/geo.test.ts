import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { KOREA } from "../countries";
import { buildCountryMap } from "../load";
import { locateRegion } from "../locate";

const topology = JSON.parse(
  readFileSync(join(process.cwd(), "public", KOREA.topoUrl), "utf8"),
) as Topology;
const map = buildCountryMap(KOREA, topology);

describe("buildCountryMap", () => {
  it("대한민국 시/군/구 250개를 불러온다", () => {
    expect(map.regions).toHaveLength(250);
    expect(new Set(map.regions.map((r) => r.id)).size).toBe(250);
  });

  it("모든 지역이 SVG path 와 상위 시/도를 가진다", () => {
    for (const r of map.regions) {
      expect(r.path.startsWith("M")).toBe(true);
      expect(r.parentName).toBeTruthy();
      const [[x0, y0], [x1, y1]] = r.bounds;
      expect(x0).toBeGreaterThanOrEqual(0);
      expect(y0).toBeGreaterThanOrEqual(0);
      expect(x1).toBeLessThanOrEqual(map.width);
      expect(y1).toBeLessThanOrEqual(map.height);
    }
  });

  it("일반구 이름을 띄어 쓴다", () => {
    const names = map.regions.map((r) => r.name);
    expect(names).toContain("수원시 장안구");
    expect(names).toContain("서귀포시");
    expect(names).toContain("시흥시");
  });

  it("시/도 경계선과 외곽선을 만든다", () => {
    expect(map.level1Borders.length).toBeGreaterThan(0);
    expect(map.outline.length).toBeGreaterThan(0);
  });
});

describe("locateRegion", () => {
  const cases: [string, number, number, string, string][] = [
    ["서울시청", 126.9779, 37.5663, "서울특별시", "중구"],
    ["해운대 해수욕장", 129.1586, 35.1587, "부산광역시", "해운대구"],
    ["부천시청", 126.766, 37.5035, "경기도", "부천시"],
    ["제주공항", 126.4930, 33.5104, "제주특별자치도", "제주시"],
    ["경포대", 128.8966, 37.7955, "강원도", "강릉시"],
  ];

  it.each(cases)("%s → %s %s", (_, lon, lat, parent, name) => {
    const r = locateRegion(map.regions, lon, lat);
    expect(r?.parentName).toBe(parent);
    expect(r?.name).toBe(name);
  });

  it("국외 좌표는 판정하지 않는다", () => {
    expect(locateRegion(map.regions, 139.767, 35.681)).toBeNull(); // 도쿄
  });
});
