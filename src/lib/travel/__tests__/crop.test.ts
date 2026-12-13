import { describe, expect, it } from "vitest";
import type { Bounds } from "@/lib/geo/types";
import { coverRect, normalizeCrop, panCrop } from "../crop";

const bounds: Bounds = [
  [100, 200],
  [300, 300],
]; // 200 × 100 (가로로 긴 지역)

function covers(rect: ReturnType<typeof coverRect>) {
  const [[x0, y0], [x1, y1]] = bounds;
  return (
    rect.x <= x0 && rect.y <= y0 && rect.x + rect.width >= x1 && rect.y + rect.height >= y1
  );
}

describe("coverRect", () => {
  it("세로 사진도 지역을 빈틈 없이 덮고 비율을 유지한다", () => {
    const rect = coverRect(bounds, 600, 900);
    expect(covers(rect)).toBe(true);
    expect(rect.width / rect.height).toBeCloseTo(600 / 900);
  });

  it("어떤 crop 값이어도 지역을 덮는다", () => {
    for (const crop of [
      { x: 0, y: 0, zoom: 1 },
      { x: 1, y: 1, zoom: 1 },
      { x: 0, y: 1, zoom: 5 },
      { x: -3, y: 9, zoom: 0.1 },
    ]) {
      expect(covers(coverRect(bounds, 800, 600, crop))).toBe(true);
    }
  });

  it("x=0 이면 사진의 왼쪽, x=1 이면 오른쪽이 보인다", () => {
    const left = coverRect(bounds, 1000, 1000, { x: 0, y: 0.5, zoom: 2 });
    const right = coverRect(bounds, 1000, 1000, { x: 1, y: 0.5, zoom: 2 });
    expect(left.x).toBeGreaterThan(right.x);
  });
});

describe("panCrop", () => {
  it("사진을 오른쪽으로 끌면 왼쪽 부분이 더 보인다", () => {
    const crop = normalizeCrop({ zoom: 2 });
    const rect = coverRect(bounds, 1000, 1000, crop);
    const next = panCrop(crop, rect, bounds, 20, 0);
    expect(next.x).toBeLessThan(crop.x);
    expect(covers(coverRect(bounds, 1000, 1000, next))).toBe(true);
  });
});
