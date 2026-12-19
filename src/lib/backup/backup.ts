import type {
  ImageVariant,
  Photo,
  RegionSelection,
  TravelProfile,
} from "@/lib/travel/types";
import { createZip, readZip, type ZipEntry } from "./zip";

/**
 * 백업 파일: manifest.json + photos/{id}/original.webp, thumbnail.webp 를 담은 ZIP.
 * 사진과 대표 사진·거주지·도전을 다른 기기나 새 브라우저로 옮길 수 있다.
 * 일반 압축 프로그램으로 열어 사진을 꺼낼 수도 있다.
 */

const FORMAT = "mapic-backup";
const VERSION = 1;
const VARIANTS: ImageVariant[] = ["original", "thumbnail"];

export interface BackupManifest {
  format: typeof FORMAT;
  version: number;
  exportedAt: string;
  photos: Photo[];
  selections: RegionSelection[];
  profile: TravelProfile;
}

export interface BackupData {
  manifest: BackupManifest;
  /** `${photoId}/${variant}` → 이미지 */
  images: Map<string, Blob>;
}

const imagePath = (id: string, variant: ImageVariant) =>
  `photos/${id}/${variant}.webp`;

export async function createBackup(
  data: Omit<BackupManifest, "format" | "version" | "exportedAt">,
  getImage: (id: string, variant: ImageVariant) => Promise<Blob | null>,
  now = new Date(),
): Promise<Blob> {
  const entries: ZipEntry[] = [];
  const photos: Photo[] = [];
  for (const photo of data.photos) {
    const blobs = await Promise.all(VARIANTS.map((v) => getImage(photo.id, v)));
    // 이미지가 없는 사진(저장소가 일부 지워진 경우)은 빼고 담는다.
    if (blobs.some((b) => !b)) continue;
    photos.push(photo);
    VARIANTS.forEach((v, i) =>
      entries.push({ name: imagePath(photo.id, v), data: blobs[i]! }),
    );
  }
  const ids = new Set(photos.map((p) => p.id));
  const manifest: BackupManifest = {
    format: FORMAT,
    version: VERSION,
    exportedAt: now.toISOString(),
    photos,
    selections: data.selections.filter((s) => ids.has(s.photoId)),
    profile: data.profile,
  };
  entries.unshift({
    name: "manifest.json",
    data: new Blob([JSON.stringify(manifest, null, 2)], {
      type: "application/json",
    }),
  });
  return createZip(entries, now);
}

export async function readBackup(file: Blob): Promise<BackupData> {
  const entries = await readZip(file);
  const manifestEntry = entries.find((e) => e.name === "manifest.json");
  if (!manifestEntry) throw new Error("mapic 백업 파일이 아니에요");
  let manifest: BackupManifest;
  try {
    manifest = JSON.parse(await manifestEntry.data.text());
  } catch {
    throw new Error("백업 파일이 손상됐어요");
  }
  if (manifest.format !== FORMAT) throw new Error("mapic 백업 파일이 아니에요");
  if (manifest.version > VERSION)
    throw new Error(
      "더 새로운 버전의 mapic 에서 만든 백업이에요. 페이지를 새로고침해 주세요",
    );

  const byName = new Map(entries.map((e) => [e.name, e.data]));
  const images = new Map<string, Blob>();
  for (const photo of manifest.photos)
    for (const v of VARIANTS) {
      const blob = byName.get(imagePath(photo.id, v));
      if (blob)
        images.set(
          `${photo.id}/${v}`,
          new Blob([blob], { type: "image/webp" }),
        );
    }
  return { manifest, images };
}

export interface MergePlan {
  photos: Photo[];
  selections: RegionSelection[];
  profile: Partial<TravelProfile>;
}

/**
 * 지금 기록에 백업을 합친다. 지금 기록은 지우거나 바꾸지 않는다.
 *  - 사진: 같은 ID 가 없는 것만 (이미지 두 벌이 모두 있는 것만) 더한다
 *  - 대표 사진: 아직 대표 사진이 없는 지역만
 *  - 거주지·도전: 지금 비어 있을 때만
 */
export function planMerge(
  current: {
    photos: Photo[];
    selections: RegionSelection[];
    profile: TravelProfile;
  },
  backup: BackupData,
): MergePlan {
  const have = new Set(current.photos.map((p) => p.id));
  const photos = backup.manifest.photos.filter(
    (p) =>
      !have.has(p.id) &&
      VARIANTS.every((v) => backup.images.has(`${p.id}/${v}`)),
  );
  const available = new Set([...have, ...photos.map((p) => p.id)]);
  const filled = new Set(current.selections.map((s) => s.regionId));
  const selections = backup.manifest.selections.filter(
    (s) => !filled.has(s.regionId) && available.has(s.photoId),
  );
  const profile: Partial<TravelProfile> = {};
  if (!current.profile.home && backup.manifest.profile.home)
    profile.home = backup.manifest.profile.home;
  if (!current.profile.challenge && backup.manifest.profile.challenge)
    profile.challenge = backup.manifest.profile.challenge;
  return { photos, selections, profile };
}
