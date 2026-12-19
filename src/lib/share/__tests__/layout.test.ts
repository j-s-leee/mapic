import { describe, expect, it } from "vitest";
import { fitFontSize, fitInto } from "../layout";

describe("fitInto", () => {
  it("세로로 긴 지도를 높이에 맞춰 가로 가운데 정렬한다", () => {
    const { scale, dx, dy } = fitInto(500, 1000, { x: 0, y: 100, width: 800, height: 500 });
    expect(scale).toBe(0.5);
    expect(dx).toBe(275); // (800 - 250) / 2
    expect(dy).toBe(100);
  });

  it("가로로 긴 지도는 너비에 맞춘다", () => {
    const { scale, dx, dy } = fitInto(1000, 100, { x: 10, y: 0, width: 500, height: 500 });
    expect(scale).toBe(0.5);
    expect(dx).toBe(10);
    expect(dy).toBe(225);
  });
});

describe("fitFontSize", () => {
  const measure = (chars: number) => (size: number) => chars * size;
  it("너비에 들어가는 가장 큰 크기를 고른다", () => {
    expect(fitFontSize(measure(3), 900, 112, 56)).toBe(112);
    expect(fitFontSize(measure(10), 900, 112, 56)).toBe(90);
  });
  it("아무리 줄여도 넘치면 최소 크기", () => {
    expect(fitFontSize(measure(40), 900, 112, 56)).toBe(56);
  });
});
