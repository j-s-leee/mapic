import { describe, expect, it } from "vitest";
import { pickAutoRepresentatives } from "../auto-fill";
import type { Photo } from "../types";

const photo = (id: string, regionId: string | null, takenAt: string | null): Photo => ({
  id,
  regionId,
  latitude: null,
  longitude: null,
  takenAt,
  createdAt: "2026-01-01T00:00:00.000Z",
  width: 1,
  height: 1,
  regionSource: "gps",
  camera: null,
  fileName: id,
});

describe("pickAutoRepresentatives", () => {
  it("지역마다 가장 최근에 찍은 사진을 고른다", () => {
    const picks = pickAutoRepresentatives(
      [
        photo("a", "KR-1", "2024-05-01T00:00:00Z"),
        photo("b", "KR-1", "2025-05-01T00:00:00Z"),
        photo("c", "KR-2", null),
      ],
      new Set(),
    );
    expect(picks).toEqual(
      new Map([
        ["KR-1", "b"],
        ["KR-2", "c"],
      ]),
    );
  });

  it("이미 대표 사진이 있는 지역과 지역이 없는 사진은 건너뛴다", () => {
    const picks = pickAutoRepresentatives(
      [photo("a", "KR-1", null), photo("b", null, null), photo("c", "KR-3", null)],
      new Set(["KR-1"]),
    );
    expect(picks).toEqual(new Map([["KR-3", "c"]]));
  });
});
