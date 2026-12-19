import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { KOREA } from "@/lib/geo/countries";
import { buildCountryMap } from "@/lib/geo/load";
import {
  level1Progress,
  milestoneOf,
  newlyCompleted,
  nextGoal,
} from "../progress";

const topology = JSON.parse(
  readFileSync(join(process.cwd(), "public", KOREA.topoUrl), "utf8"),
) as Topology;
const map = buildCountryMap(KOREA, topology);
const regionsOf = (name: string) =>
  map.regions.filter((r) => r.parentName === name);

describe("level1Progress", () => {
  it("시/도마다 전체·방문·남은 수를 센다", () => {
    const jeju = regionsOf("제주특별자치도");
    const progress = level1Progress(map.regions, new Set([jeju[0].id]));
    const p = progress.find((x) => x.name === "제주특별자치도")!;
    expect(p).toMatchObject({
      total: jeju.length,
      visited: 1,
      remaining: jeju.length - 1,
    });
    expect(progress.reduce((s, x) => s + x.total, 0)).toBe(map.regions.length);
  });

  it("모두 채우면 완성이고, 새로 완성한 시/도를 찾는다", () => {
    const jeju = regionsOf("제주특별자치도");
    const before = level1Progress(map.regions, new Set([jeju[0].id]));
    const after = level1Progress(map.regions, new Set(jeju.map((r) => r.id)));
    expect(newlyCompleted(before, after).map((p) => p.name)).toEqual([
      "제주특별자치도",
    ]);
    expect(newlyCompleted(after, after)).toEqual([]);
  });
});

describe("nextGoal", () => {
  it("시작한 시/도 중 남은 곳이 가장 적은 곳을 고른다", () => {
    const gyeonggi = regionsOf("경기도");
    const jeju = regionsOf("제주특별자치도");
    const visited = new Set(
      [...gyeonggi.slice(0, 3), jeju[0]].map((r) => r.id),
    );
    expect(nextGoal(level1Progress(map.regions, visited))?.name).toBe(
      "제주특별자치도",
    );
  });

  it("시작한 곳이 없으면 없다", () => {
    expect(nextGoal(level1Progress(map.regions, new Set()))).toBeNull();
  });
});

describe("milestoneOf", () => {
  it("달성한 단계와 다음 단계", () => {
    expect(milestoneOf(0, 250)).toEqual({ reached: null, next: 1 });
    expect(milestoneOf(12, 250)).toEqual({ reached: 10, next: 30 });
    expect(milestoneOf(250, 250)).toEqual({ reached: 250, next: null });
  });
});
