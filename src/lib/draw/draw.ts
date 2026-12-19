import type { Bounds, RegionShape } from "@/lib/geo/types";

/**
 * 다음 여행지 뽑기.
 * 아직 대표 사진이 없는(가보지 않은) 시/군/구 중에서 하나를 고른다.
 */

export type DrawRangeId = "nearby" | "daytrip" | "nationwide";

export interface DrawRange {
  id: DrawRangeId;
  label: string;
  /** 거주지 중심점 기준 직선거리 상한. null 이면 제한 없음 */
  maxKm: number | null;
  description: string;
}

export const DRAW_RANGES: DrawRange[] = [
  { id: "nearby", label: "근교", maxKm: 50, description: "50km 이내" },
  { id: "daytrip", label: "당일치기", maxKm: 120, description: "120km 이내" },
  { id: "nationwide", label: "전국", maxKm: null, description: "어디든" },
];

export function drawRange(id: DrawRangeId) {
  return DRAW_RANGES.find((r) => r.id === id) ?? DRAW_RANGES[2];
}

/** 두 경위도 사이의 대권 거리 (km) */
export function distanceKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface CandidateOptions {
  visitedIds: Set<string>;
  /** 거주지. 없으면 거리 제한을 적용할 수 없다. */
  home: RegionShape | null;
  range: DrawRangeId;
}

/** 뽑기 후보: 가보지 않은 지역 (거주지 자체는 제외), 거리 범위 안 */
export function drawCandidates(regions: RegionShape[], opts: CandidateOptions) {
  const { maxKm } = drawRange(opts.range);
  return regions.filter((r) => {
    if (opts.visitedIds.has(r.id)) return false;
    if (opts.home && r.id === opts.home.id) return false;
    if (maxKm !== null && opts.home)
      return distanceKm(opts.home.center, r.center) <= maxKm;
    return true;
  });
}

/**
 * 뽑는 동안 보여줄 지도 범위. 거리 제한이 있으면 후보와 거주지를 모두 담는 범위,
 * 전국이면 null (지도 전체).
 */
export function drawViewBounds(
  pool: RegionShape[],
  home: RegionShape | null,
  range: DrawRangeId,
): Bounds | null {
  if (drawRange(range).maxKm === null || pool.length === 0) return null;
  const all = home ? [...pool, home] : pool;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { bounds } of all) {
    x0 = Math.min(x0, bounds[0][0]);
    y0 = Math.min(y0, bounds[0][1]);
    x1 = Math.max(x1, bounds[1][0]);
    y1 = Math.max(y1, bounds[1][1]);
  }
  return [
    [x0, y0],
    [x1, y1],
  ];
}

export type Random = () => number;

export function pickOne<T>(items: T[], random: Random = Math.random): T {
  return items[Math.floor(random() * items.length) % items.length];
}

export interface SpinFrame {
  id: string;
  /** 이 칸에 머무는 시간 (ms) */
  holdMs: number;
}

interface SpinPoint {
  id: string;
  /** 투영 좌표계 중심점 */
  centroid: [number, number];
}

const SPIN_STEPS = 30;
const LANDING_STEPS = 6;
const FASTEST_MS = 45;
const SLOWEST_MS = 460;

/**
 * 룰렛처럼 보이는 하이라이트 순서를 만든다.
 *  - 앞부분: 후보를 지도 중심 기준 각도 순으로 정렬해, 빛이 지도를 크게 돌도록 건너뛴다.
 *  - 끝부분: 결과 지역의 가까운 이웃을 먼 순서로 스친 뒤 결과에 멈춘다 (아슬아슬한 느낌).
 *  - 칸마다 머무는 시간은 점점 길어진다 (감속).
 */
export function buildSpin(
  candidates: SpinPoint[],
  targetId: string,
  random: Random = Math.random,
): SpinFrame[] {
  const target = candidates.find((c) => c.id === targetId);
  if (!target) throw new Error(`target ${targetId} is not a candidate`);
  const others = candidates.filter((c) => c.id !== targetId);
  if (others.length === 0) return [{ id: targetId, holdMs: SLOWEST_MS }];

  const cx = candidates.reduce((s, c) => s + c.centroid[0], 0) / candidates.length;
  const cy = candidates.reduce((s, c) => s + c.centroid[1], 0) / candidates.length;
  const byAngle = [...others].sort(
    (a, b) =>
      Math.atan2(a.centroid[1] - cy, a.centroid[0] - cx) -
      Math.atan2(b.centroid[1] - cy, b.centroid[0] - cx),
  );

  const dist = (p: SpinPoint) =>
    (p.centroid[0] - target.centroid[0]) ** 2 + (p.centroid[1] - target.centroid[1]) ** 2;
  const neighbours = [...others]
    .sort((a, b) => dist(a) - dist(b))
    .slice(0, Math.min(LANDING_STEPS - 1, others.length))
    .reverse(); // 먼 이웃 → 가까운 이웃

  const sweepSteps = SPIN_STEPS - neighbours.length - 1;
  // 대략 두 바퀴 돌도록 건너뛰는 폭
  const stride = Math.max(1, Math.round(byAngle.length / (sweepSteps / 2)));
  let index = Math.floor(random() * byAngle.length);
  const ids: string[] = [];
  for (let i = 0; i < sweepSteps; i++) {
    let id = byAngle[index % byAngle.length].id;
    if (id === ids[ids.length - 1] && byAngle.length > 1)
      id = byAngle[(index + 1) % byAngle.length].id;
    ids.push(id);
    index += stride;
  }
  for (const n of neighbours) {
    if (ids[ids.length - 1] !== n.id) ids.push(n.id);
  }
  ids.push(targetId);

  return ids.map((id, i) => {
    const t = ids.length === 1 ? 1 : i / (ids.length - 1);
    return { id, holdMs: Math.round(FASTEST_MS + (SLOWEST_MS - FASTEST_MS) * t ** 3) };
  });
}
