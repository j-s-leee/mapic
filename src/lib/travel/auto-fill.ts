import type { Photo } from "./types";

/**
 * 대표 사진이 없는 지역에 자동으로 넣을 사진을 고른다.
 * 지역마다 가장 최근에 찍은 사진(촬영일이 없으면 등록일)을 쓴다.
 *
 * @param photos 후보 사진 (보통 방금 등록한 사진)
 * @param filledRegionIds 이미 대표 사진이 있는 지역. 사용자가 고른 사진은 바꾸지 않는다.
 * @returns 지역 ID → 사진 ID
 */
export function pickAutoRepresentatives(
  photos: Photo[],
  filledRegionIds: ReadonlySet<string>,
): Map<string, string> {
  const best = new Map<string, Photo>();
  const when = (p: Photo) => p.takenAt ?? p.createdAt;
  for (const p of photos) {
    if (!p.regionId || filledRegionIds.has(p.regionId)) continue;
    const current = best.get(p.regionId);
    if (!current || when(p) > when(current)) best.set(p.regionId, p);
  }
  return new Map([...best].map(([regionId, p]) => [regionId, p.id]));
}
