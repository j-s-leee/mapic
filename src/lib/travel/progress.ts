import type { RegionShape } from "@/lib/geo/types";

/**
 * 여행 기록: 시/도별 진행률, 완성한 시/도, 다음 목표.
 * 기록은 저장하지 않고 지금 채운 지역에서 매번 계산한다 (사진을 해제하면 기록도 돌아간다).
 */

export interface Level1Progress {
  /** 시/도 ID (예: KR-41) */
  id: string;
  name: string;
  total: number;
  visited: number;
  remaining: number;
  completed: boolean;
}

export function level1Progress(
  regions: RegionShape[],
  visitedIds: ReadonlySet<string>,
): Level1Progress[] {
  const byId = new Map<string, Level1Progress>();
  for (const r of regions) {
    const id = r.parentId ?? "";
    const p = byId.get(id) ?? {
      id,
      name: r.parentName ?? "",
      total: 0,
      visited: 0,
      remaining: 0,
      completed: false,
    };
    p.total += 1;
    if (visitedIds.has(r.id)) p.visited += 1;
    byId.set(id, p);
  }
  return [...byId.values()]
    .map((p) => ({
      ...p,
      remaining: p.total - p.visited,
      completed: p.visited === p.total,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * 다음 목표로 권할 시/도: 이미 시작했고(1곳 이상) 아직 완성하지 않은 곳 중 남은 곳이 가장 적은 곳.
 * 남은 수가 같으면 진행률이 높은 곳. 시작한 곳이 없으면 null.
 */
export function nextGoal(progress: Level1Progress[]): Level1Progress | null {
  const started = progress.filter((p) => p.visited > 0 && !p.completed);
  started.sort(
    (a, b) =>
      a.remaining - b.remaining || b.visited / b.total - a.visited / a.total,
  );
  return started[0] ?? null;
}

/** 전체 방문 지역 수 기념 단계 */
export const MILESTONES = [1, 10, 30, 50, 100, 150, 200] as const;

/** visited 이하로 달성한 가장 큰 단계와, 다음 단계 (모두 달성했으면 전체 수) */
export function milestoneOf(visited: number, total: number) {
  const steps = [...MILESTONES.filter((m) => m < total), total];
  const reached = [...steps].reverse().find((m) => visited >= m) ?? null;
  const next = steps.find((m) => visited < m) ?? null;
  return { reached, next };
}

/** 이번 변화로 새로 완성한 시/도 */
export function newlyCompleted(
  before: Level1Progress[],
  after: Level1Progress[],
) {
  const was = new Set(before.filter((p) => p.completed).map((p) => p.id));
  return after.filter((p) => p.completed && !was.has(p.id));
}
