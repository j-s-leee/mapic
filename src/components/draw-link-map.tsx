import type { CountryMap } from "@/lib/geo/types";

/**
 * 링크 공유 페이지의 작은 지도: 전국 윤곽과 시/도 경계 위에 뽑힌 지역을 강조한다.
 * 지도 SVG 라 좌표·도형을 직접 다루고, 색은 테마 토큰을 쓴다.
 */
export function DrawLinkMap({
  map,
  regionId,
}: {
  map: CountryMap;
  regionId: string;
}) {
  const region = map.regions.find((r) => r.id === regionId);
  return (
    <svg
      viewBox={`0 0 ${map.width} ${map.height}`}
      role="img"
      aria-label={region ? `${region.name} 위치` : "지도"}
      className="mx-auto block h-auto max-h-[40dvh] w-full"
    >
      <path d={map.outline} className="fill-(--color-background-muted)" />
      <path
        d={map.level1Borders}
        className="fill-none stroke-(--color-border-control)"
        strokeWidth={0.8}
      />
      {region && (
        <circle
          cx={region.centroid[0]}
          cy={region.centroid[1]}
          r={22}
          className="fill-none stroke-(--color-accent)"
          strokeWidth={2.5}
        />
      )}
      {region && (
        <path
          d={region.path}
          className="fill-(--color-accent) stroke-(--color-background-body)"
          strokeWidth={1}
        />
      )}
    </svg>
  );
}
