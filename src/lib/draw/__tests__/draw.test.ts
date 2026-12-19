import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { KOREA } from "@/lib/geo/countries";
import { buildCountryMap } from "@/lib/geo/load";
import { buildSpin, distanceKm, drawCandidates, drawViewBounds } from "../draw";

const topology = JSON.parse(
  readFileSync(join(process.cwd(), "public", KOREA.topoUrl), "utf8"),
) as Topology;
const map = buildCountryMap(KOREA, topology);
const byName = (name: string) => map.regions.find((r) => r.name === name)!;

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("distanceKm", () => {
  it("서울 중구 ↔ 부산 해운대구는 약 320km", () => {
    // "중구"는 여러 시에 있으므로 코드로 찾는다
    const seoulJung = map.regions.find((r) => r.id === "KR-11020")!;
    const d = distanceKm(seoulJung.center, byName("해운대구").center);
    expect(d).toBeGreaterThan(290);
    expect(d).toBeLessThan(350);
  });

  it("지역 중심점은 대한민국 범위 안에 있다", () => {
    for (const r of map.regions) {
      expect(r.center[0]).toBeGreaterThan(124);
      expect(r.center[0]).toBeLessThan(132);
      expect(r.center[1]).toBeGreaterThan(33);
      expect(r.center[1]).toBeLessThan(39);
    }
  });
});

describe("drawCandidates", () => {
  const home = byName("부천시");

  it("방문한 지역과 거주지는 제외한다", () => {
    const visited = new Set([byName("강릉시").id]);
    const all = drawCandidates(map.regions, {
      visitedIds: visited,
      home,
      range: "nationwide",
    });
    expect(all).toHaveLength(248);
    expect(all.some((r) => r.id === home.id)).toBe(false);
  });

  it("범위가 좁을수록 후보가 줄고, 근교 후보는 50km 이내다", () => {
    const opts = { visitedIds: new Set<string>(), home };
    const nearby = drawCandidates(map.regions, { ...opts, range: "nearby" });
    const daytrip = drawCandidates(map.regions, { ...opts, range: "daytrip" });
    expect(nearby.length).toBeGreaterThan(10);
    expect(nearby.length).toBeLessThan(daytrip.length);
    expect(daytrip.length).toBeLessThan(249);
    for (const r of nearby) expect(distanceKm(home.center, r.center)).toBeLessThanOrEqual(50);
    expect(nearby.some((r) => r.name === "제주시")).toBe(false);
  });

  it("거주지가 없으면 거리 제한 없이 뽑는다", () => {
    const all = drawCandidates(map.regions, {
      visitedIds: new Set(),
      home: null,
      range: "nearby",
    });
    expect(all).toHaveLength(250);
  });
});

describe("buildSpin", () => {
  const points = map.regions.map((r) => ({ id: r.id, centroid: r.centroid }));

  it("결과 지역에서 멈추고 점점 느려진다", () => {
    const target = byName("정선군").id;
    const frames = buildSpin(points, target, seeded(1));
    expect(frames.at(-1)!.id).toBe(target);
    expect(frames.length).toBeGreaterThanOrEqual(20);
    for (let i = 1; i < frames.length; i++)
      expect(frames[i].holdMs).toBeGreaterThanOrEqual(frames[i - 1].holdMs);
    for (let i = 1; i < frames.length; i++)
      expect(frames[i].id).not.toBe(frames[i - 1].id);
  });

  it("후보가 적어도 동작한다", () => {
    const two = points.slice(0, 2);
    const frames = buildSpin(two, two[1].id, seeded(2));
    expect(frames.at(-1)!.id).toBe(two[1].id);
    expect(buildSpin(two.slice(0, 1), two[0].id)).toHaveLength(1);
  });
});

describe("drawViewBounds", () => {
  const home = byName("해운대구");
  const contains = (outer: number[][], inner: number[][]) =>
    outer[0][0] <= inner[0][0] &&
    outer[0][1] <= inner[0][1] &&
    outer[1][0] >= inner[1][0] &&
    outer[1][1] >= inner[1][1];

  it("근교는 후보와 거주지를 모두 담고 전국보다 좁다", () => {
    const pool = drawCandidates(map.regions, { visitedIds: new Set(), home, range: "nearby" });
    const bounds = drawViewBounds(pool, home, "nearby")!;
    for (const r of [...pool, home]) expect(contains(bounds, r.bounds)).toBe(true);
    expect(bounds[1][0] - bounds[0][0]).toBeLessThan(map.width / 2);
  });

  it("전국이면 지도 전체를 쓴다", () => {
    expect(drawViewBounds(map.regions, home, "nationwide")).toBeNull();
  });
});
