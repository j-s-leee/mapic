import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { findRegion } from "@/lib/geo/server-map";
import { STONE_LIGHT as C } from "@/lib/share/theme-colors";

/**
 * 링크 미리보기 이미지 (카카오톡·메시지 등). 사진은 사용자 기기에만 있으므로
 * 지역 위치와 이름만 그린다. 지역마다 처음 요청될 때 만들고 저장해 둔다.
 * 서버에서는 CSS 변수를 읽을 수 없어 stone 라이트 테마 값을 쓴다.
 */

export const alt = "mapic 에서 뽑은 다음 여행지";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** 페이지처럼 지역마다 처음 요청될 때 한 번 만들고 저장해 둔다 (요청마다 그리지 않는다). */
export function generateStaticParams() {
  return [];
}

const fonts = Promise.all(
  (["Medium", "Bold"] as const).map((w) =>
    readFile(join(process.cwd(), "assets/fonts", `Pretendard-${w}.otf`)),
  ),
);

export default async function Image({
  params,
}: {
  params: Promise<{ region: string }>;
}) {
  const { map, region } = await findRegion(
    decodeURIComponent((await params).region),
  );
  const [medium, bold] = await fonts;
  const mapHeight = 560;
  const mapWidth = (map.width / map.height) * mapHeight;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        background: C.background,
        fontFamily: "Pretendard",
        padding: "0 72px",
      }}
    >
      <div
        style={{ display: "flex", flexDirection: "column", flex: 1, gap: 12 }}
      >
        <div style={{ fontSize: 34, fontWeight: 700, color: C.accent }}>
          mapic · 다음 여행지
        </div>
        {region?.parentName && (
          <div style={{ fontSize: 44, fontWeight: 500, color: C.muted }}>
            {region.parentName}
          </div>
        )}
        <div
          style={{
            fontSize: (region?.name.length ?? 0) > 6 ? 84 : 112,
            fontWeight: 700,
            color: C.foreground,
            lineHeight: 1.1,
            wordBreak: "keep-all",
          }}
        >
          {region?.name ?? "다음 여행지 뽑기"}
        </div>
        <div
          style={{
            fontSize: 32,
            fontWeight: 500,
            color: C.muted,
            marginTop: 24,
          }}
        >
          나도 안 가본 곳 중에서 뽑아보기 →
        </div>
      </div>
      <svg
        width={mapWidth}
        height={mapHeight}
        viewBox={`0 0 ${map.width} ${map.height}`}
      >
        <path d={map.outline} fill={C.unvisited} />
        <path
          d={map.level1Borders}
          fill="none"
          stroke={C.level1Stroke}
          strokeWidth={0.8}
        />
        {region && (
          <circle
            cx={region.centroid[0]}
            cy={region.centroid[1]}
            r={22}
            fill="none"
            stroke={C.accent}
            strokeWidth={2.5}
          />
        )}
        {region && (
          <path
            d={region.path}
            fill={C.accent}
            stroke={C.background}
            strokeWidth={1}
          />
        )}
      </svg>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Pretendard", data: medium, weight: 500, style: "normal" },
        { name: "Pretendard", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
