import { describe, expect, it } from "vitest";
import type { Photo, RegionSelection, TravelProfile } from "@/lib/travel/types";
import { createBackup, planMerge, readBackup } from "../backup";

const photo = (id: string, regionId: string): Photo => ({
  id,
  regionId,
  takenAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  width: 4,
  height: 3,
  regionSource: "gps",
  camera: null,
  fileName: `${id}.jpg`,
});
const sel = (regionId: string, photoId: string): RegionSelection => ({
  regionId,
  photoId,
  updatedAt: "2026-01-02T00:00:00.000Z",
});
const empty: TravelProfile = { home: null, challenge: null };
const image = (id: string, v: string) =>
  new Blob([`${id}:${v}`], { type: "image/webp" });

describe("createBackup / readBackup", () => {
  it("사진·대표 사진·거주지를 담고 이미지 없는 사진은 뺀다", async () => {
    const zip = await createBackup(
      {
        photos: [photo("a", "KR-11010"), photo("missing", "KR-11020")],
        selections: [sel("KR-11010", "a"), sel("KR-11020", "missing")],
        profile: {
          home: { regionId: "KR-11010", source: "manual", updatedAt: "" },
          challenge: null,
        },
      },
      async (id, v) => (id === "missing" ? null : image(id, v)),
    );
    const { manifest, images } = await readBackup(zip);
    expect(manifest.photos.map((p) => p.id)).toEqual(["a"]);
    expect(manifest.selections).toEqual([sel("KR-11010", "a")]);
    expect(manifest.profile.home?.regionId).toBe("KR-11010");
    expect(await images.get("a/original")?.text()).toBe("a:original");
  });

  it("다른 파일이면 알려준다", async () => {
    await expect(readBackup(new Blob(["x"]))).rejects.toThrow();
  });
});

describe("planMerge", () => {
  it("지금 기록은 그대로 두고 없는 것만 더한다", () => {
    const images = new Map(
      ["a", "b"].flatMap((id) =>
        ["original", "thumbnail"].map(
          (v) => [`${id}/${v}`, image(id, v)] as const,
        ),
      ),
    );
    const plan = planMerge(
      {
        photos: [photo("a", "KR-11010")],
        selections: [sel("KR-11010", "a")],
        profile: {
          ...empty,
          home: { regionId: "KR-26010", source: "manual", updatedAt: "" },
        },
      },
      {
        manifest: {
          format: "mapic-backup",
          version: 1,
          exportedAt: "",
          photos: [
            photo("a", "KR-11010"),
            photo("b", "KR-11020"),
            photo("c", "KR-11030"),
          ],
          selections: [
            sel("KR-11010", "b"),
            sel("KR-11020", "b"),
            sel("KR-11030", "c"),
          ],
          profile: {
            home: { regionId: "KR-11010", source: "manual", updatedAt: "" },
            challenge: {
              regionId: "KR-11040",
              range: "nationwide",
              drawnAt: "",
            },
          },
        },
        images,
      },
    );
    expect(plan.photos.map((p) => p.id)).toEqual(["b"]); // c 는 이미지가 없다
    expect(plan.selections).toEqual([sel("KR-11020", "b")]);
    expect(plan.profile).toEqual({
      challenge: { regionId: "KR-11040", range: "nationwide", drawnAt: "" },
    });
  });
});
