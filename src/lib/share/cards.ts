import type { Level1Area, RegionShape } from "@/lib/geo/types";

/**
 * 공유 카드 종류.
 *  - draw:   다음 여행지 뽑기 결과
 *  - map:    지금까지 채운 내 여행 지도 전체
 *  - level1: 시/도 하나 (완성했으면 트로피 카드)
 */
export type ShareCard =
  | {
      kind: "draw";
      target: RegionShape;
      candidateIds: Set<string>;
      rangeLabel: string;
      /** 거주지와의 거리. 사는 곳을 짐작하게 할 수 있어 사용자가 켰을 때만 넣는다. */
      distanceKm: number | null;
    }
  | { kind: "map"; completedLevel1: number }
  | { kind: "level1"; level1: Level1Area; visited: number; total: number };

export interface CardText {
  /** 맨 위 작은 강조 문구 */
  kicker: string;
  /** 제목 위 보조 문구 (상위 지역 등) */
  parent: string | null;
  title: string;
  sub: string;
}

export function cardText(
  card: ShareCard,
  visitedCount: number,
  total: number,
): CardText {
  switch (card.kind) {
    case "draw": {
      const parts = [];
      if (card.distanceKm !== null)
        parts.push(`집에서 직선 약 ${card.distanceKm}km`);
      parts.push(`빈칸 ${card.candidateIds.size}곳 중에서 뽑았어요`);
      return {
        kicker: `다음 여행지 · ${card.rangeLabel}`,
        parent: card.target.parentName,
        title: card.target.name,
        sub: parts.join(" · "),
      };
    }
    case "map": {
      const pct = total ? Math.round((visitedCount / total) * 1000) / 10 : 0;
      return {
        kicker: "나의 여행 지도",
        parent: "대한민국 시/군/구",
        title: `${visitedCount}곳`,
        sub:
          `${total}곳 중 ${pct}%를 내 사진으로 채웠어요` +
          (card.completedLevel1 > 0
            ? ` · 완성한 시/도 ${card.completedLevel1}곳`
            : ""),
      };
    }
    case "level1": {
      const done = card.visited === card.total;
      return {
        kicker: done ? "시/도 완성" : "시/도 채우는 중",
        parent: null,
        title: card.level1.name,
        sub: done
          ? `${card.total}곳을 모두 내 사진으로 채웠어요`
          : `${card.total}곳 중 ${card.visited}곳 · ${card.total - card.visited}곳 남았어요`,
      };
    }
  }
}

/** 공유 시트에 함께 넣는 제목과 글 */
export function cardShareMessage(card: ShareCard, visitedCount: number) {
  switch (card.kind) {
    case "draw":
      return {
        title: "mapic 다음 여행지",
        text: `다음 여행지는 ${card.target.parentName ?? ""} ${card.target.name}! 내 사진으로 채우는 여행 지도 mapic`,
      };
    case "map":
      return {
        title: "mapic 나의 여행 지도",
        text: `내 사진으로 ${visitedCount}곳을 채웠어요. 내 사진으로 채우는 여행 지도 mapic`,
      };
    case "level1":
      return {
        title: `mapic ${card.level1.name}`,
        text:
          card.visited === card.total
            ? `${card.level1.name} ${card.total}곳을 모두 내 사진으로 채웠어요! mapic`
            : `${card.level1.name} ${card.total}곳 중 ${card.visited}곳을 채웠어요. mapic`,
      };
  }
}

export function cardFileName(card: ShareCard, format: "feed" | "story") {
  const base =
    card.kind === "draw"
      ? `mapic-next-trip-${card.target.code}`
      : card.kind === "map"
        ? "mapic-my-map"
        : `mapic-${card.level1.id}`;
  return `${base}${format === "story" ? "-story" : ""}.png`;
}

/** 카드 종류·내용이 바뀌었는지 비교하는 키 */
export function cardKey(card: ShareCard) {
  switch (card.kind) {
    case "draw":
      return `draw:${card.target.id}:${card.distanceKm ?? "-"}`;
    case "map":
      return `map:${card.completedLevel1}`;
    case "level1":
      return `level1:${card.level1.id}:${card.visited}`;
  }
}
