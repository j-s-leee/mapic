"use client";

import { select } from "d3-selection";
import "d3-transition";
import {
  zoom,
  zoomIdentity,
  zoomTransform,
  type ZoomBehavior,
  type ZoomTransform,
} from "d3-zoom";
import { Minus, Plus, Scan } from "lucide-react";
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Bounds, CountryMap, MapArea } from "@/lib/geo/types";
import { coverRect, type PhotoCrop } from "@/lib/travel/crop";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";

/** 지도 위를 덮고 있는 UI(바텀시트, 결과 카드 등)의 화면 픽셀 크기 */
export interface ScreenInsets {
  top?: number;
  bottom?: number;
}

export interface FocusOptions {
  /** 최대 확대 배율 (기본 16) */
  maxScale?: number;
  /** 보이는 영역에서 대상이 차지할 비율 (기본 0.5) */
  fill?: number;
  /** 가려진 부분을 뺀 나머지 영역의 가운데에 대상을 둔다. */
  insets?: ScreenInsets;
}

export interface TravelMapHandle {
  focusArea: (area: MapArea, options?: FocusOptions) => void;
  focusBounds: (bounds: Bounds, options?: FocusOptions) => void;
  reset: () => void;
  /** 뽑기 연출. 리렌더 없이 DOM 속성만 바꿔 빠르게 깜빡일 수 있게 한다. */
  draw: {
    start: (candidateIds: string[]) => void;
    light: (regionId: string | null) => void;
    land: (regionId: string) => void;
    end: () => void;
  };
}

/** 지도 영역을 채울 사진 */
export interface AreaFill {
  url: string;
  width: number;
  height: number;
  crop?: PhotoCrop;
}

interface TravelMapProps {
  map: CountryMap;
  /** 영역 ID(시/군/구 또는 그룹) → 채울 사진 (VISITED 상태) */
  fills: Map<string, AreaFill>;
  selectedId: string | null;
  /** 뽑기로 정한 다음 여행지 (점선 테두리) */
  challengeId?: string | null;
  /** 줌 버튼을 숨긴다 (뽑기 연출 중 등) */
  isControlsHidden?: boolean;
  onSelect: (area: MapArea | null) => void;
}

const MAX_ZOOM = 40;
/**
 * 화면상 배율이 이 값 이상이면 그룹(서울특별시, 수원시 등)을 구 단위로 나눠 보여주고
 * 지역 이름을 표시한다.
 */
const DETAIL_MIN_SCREEN_SCALE = 2.5;
const LABEL_FONT_PX = 11;
/** 줌하는 중 선 두께·글자 크기를 다시 맞추는 배율 변화 (log, 약 25%) */
const RESTYLE_DRIFT = Math.log(1.25);

/**
 * 지역 이름이 영역 안에 들어갈 만큼 확대됐을 때만 표시해 겹침을 줄인다.
 * 글자 폭(대략 글자 수 × 글자 크기)이 영역 폭에 들어가는 화면 배율을 미리 계산해 둔다.
 */
function labelMinScale(name: string, bounds: Bounds) {
  const width = bounds[1][0] - bounds[0][0];
  const textPx = name.length * LABEL_FONT_PX;
  return Math.max(DETAIL_MIN_SCREEN_SCALE, textPx / (width * 0.9));
}

/**
 * GeoJSON → SVG path → clipPath 로 대표 사진을 지역 경계 안에 채우는 여행 지도.
 *
 * 지역 상태
 *  - UNVISITED: 기본 영역 색
 *  - VISITED:   대표 사진으로 채움
 *  - SELECTED:  강조 테두리
 *  - HOVER:     CSS :hover 로 처리 (리렌더 없음)
 *
 * 줌 단계 (svg[data-zoom])
 *  - overview: 그룹은 하나의 영역, 대표 사진 한 장
 *  - detail:   그룹을 구성 지역으로 나눠 표시
 */
/**
 * SVG 요소 크기와 viewBox 의 관계 (preserveAspectRatio="xMidYMid meet").
 * 줌 이벤트마다 clientWidth 를 읽으면 레이아웃이 강제되므로 크기가 바뀔 때만 잰다.
 */
interface Frame {
  width: number;
  height: number;
  /** viewBox 1 단위 = 화면 fit px */
  fit: number;
  /** viewBox 원점의 화면 위치 */
  offsetX: number;
  offsetY: number;
}

function measureFrame(svg: SVGSVGElement, mapWidth: number, mapHeight: number): Frame {
  const width = svg.clientWidth || 1;
  const height = svg.clientHeight || 1;
  const fit = Math.min(width / mapWidth, height / mapHeight);
  return {
    width,
    height,
    fit,
    offsetX: (width - mapWidth * fit) / 2,
    offsetY: (height - mapHeight * fit) / 2,
  };
}

/** 화면 좌표 → viewBox 좌표 */
const toViewBox = (f: Frame, x: number, y: number): [number, number] => [
  (x - f.offsetX) / f.fit,
  (y - f.offsetY) / f.fit,
];

export const TravelMap = forwardRef<TravelMapHandle, TravelMapProps>(
  function TravelMap(
    { map, fills, selectedId, challengeId, isControlsHidden, onSelect },
    ref,
  ) {
    const svgRef = useRef<SVGSVGElement>(null);
    const viewportRef = useRef<SVGGElement>(null);
    const labelsRef = useRef<SVGGElement>(null);
    const litRef = useRef<SVGPathElement>(null);
    const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
    const [hovered, setHovered] = useState<MapArea | null>(null);
    const hasFinePointer = useMediaQuery("(pointer: fine)", true);

    const frameRef = useRef<Frame | null>(null);

    useEffect(() => {
      const svg = svgRef.current;
      if (!svg) return;
      const frame = () =>
        (frameRef.current ??= measureFrame(svg, map.width, map.height));

      let lastZoom = "";
      /** --px 를 마지막으로 맞춘 화면 배율 */
      let styledScale = 0;
      const apply = (t: ZoomTransform, settled = false) => {
        viewportRef.current?.setAttribute("transform", t.toString());
        // viewBox → 화면 픽셀 배율까지 반영해 화면 기준으로 판단한다.
        const screenScale = t.k * frame().fit;
        // 선 두께·글자 크기(--px)를 바꾸면 지도의 모든 요소 스타일을 다시 계산하므로
        // 줌하는 동안에는 배율이 크게 달라졌을 때만, 끝나면 정확히 맞춘다.
        const drift = Math.abs(Math.log(screenScale / styledScale));
        if (!(settled ? drift > 0.001 : drift > RESTYLE_DRIFT)) return;
        styledScale = screenScale;
        svg.style.setProperty("--px", `${1 / screenScale}px`);
        const zoomLevel =
          screenScale >= DETAIL_MIN_SCREEN_SCALE ? "detail" : "overview";
        if (zoomLevel !== lastZoom) svg.dataset.zoom = lastZoom = zoomLevel;
        const labels = labelsRef.current;
        if (labels) {
          for (const text of labels.children as HTMLCollectionOf<SVGTextElement>) {
            const visible = screenScale >= Number(text.dataset.minScale);
            if (visible !== (text.style.display !== "none"))
              text.style.display = visible ? "" : "none";
          }
        }
      };

      // 지도 둘레에 여유를 둬, 가장자리 지역(제주 등)도 시트·카드에 가리지 않는 곳까지 옮길 수 있게 한다.
      const padX = map.width * 0.25;
      const padY = map.height * 0.5;
      const behavior = zoom<SVGSVGElement, unknown>()
        .scaleExtent([1, MAX_ZOOM])
        // 기본값(viewBox)이 아닌 실제로 보이는 화면 전체를 기준으로 이동 범위를 정한다.
        // 세로 화면에서는 viewBox 위아래로 남는 공간까지 지도로 쓸 수 있다.
        .extent(() => {
          const f = frame();
          return [toViewBox(f, 0, 0), toViewBox(f, f.width, f.height)];
        })
        .translateExtent([
          [-padX, -padY],
          [map.width + padX, map.height + padY],
        ])
        .on("zoom", (event) => apply(event.transform))
        .on("end", (event) => apply(event.transform, true));
      zoomRef.current = behavior;
      select(svg).call(behavior).on("dblclick.zoom", null);
      apply(zoomTransform(svg), true);

      // 패널이 열리고 닫혀 지도 크기가 바뀌어도 줌 단계를 다시 계산한다.
      const observer = new ResizeObserver(() => {
        frameRef.current = measureFrame(svg, map.width, map.height);
        apply(zoomTransform(svg), true);
      });
      observer.observe(svg);
      return () => {
        observer.disconnect();
        select(svg).on(".zoom", null);
      };
    }, [map.width, map.height]);

    const focusBounds = useCallback(
      (bounds: Bounds, { maxScale = 16, fill = 0.5, insets }: FocusOptions = {}) => {
        const svg = svgRef.current;
        const behavior = zoomRef.current;
        if (!svg || !behavior) return;
        const f = (frameRef.current ??= measureFrame(svg, map.width, map.height));
        const [[x0, y0], [x1, y1]] = bounds;
        const top = insets?.top ?? 0;
        const bottom = insets?.bottom ?? 0;
        // 가려지지 않은 화면 영역 (너무 좁아지면 화면의 40% 는 남긴다)
        const visibleHeight = Math.max(f.height - top - bottom, f.height * 0.4);
        const scale = Math.max(
          1,
          Math.min(
            maxScale,
            fill /
              Math.max(
                (x1 - x0) / (f.width / f.fit),
                (y1 - y0) / (visibleHeight / f.fit),
              ),
          ),
        );
        const [cx, cy] = toViewBox(
          f,
          f.width / 2,
          Math.min(top, f.height - visibleHeight) + visibleHeight / 2,
        );
        const t = zoomIdentity
          .translate(cx, cy)
          .scale(scale)
          .translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
        select(svg).transition().duration(650).call(behavior.transform, t);
      },
      [map.width, map.height],
    );

    const focusArea = useCallback(
      (area: MapArea, options?: FocusOptions) => focusBounds(area.bounds, options),
      [focusBounds],
    );

    const zoomBy = useCallback((factor: number) => {
      const svg = svgRef.current;
      const behavior = zoomRef.current;
      if (!svg || !behavior) return;
      select(svg).transition().duration(250).call(behavior.scaleBy, factor);
    }, []);

    const reset = useCallback(() => {
      const svg = svgRef.current;
      const behavior = zoomRef.current;
      if (!svg || !behavior) return;
      select(svg).transition().duration(500).call(behavior.transform, zoomIdentity);
    }, []);

    const draw = useMemo(() => {
      const regionEl = (id: string) =>
        svgRef.current?.querySelector<SVGGElement>(
          `.regions-layer .region[data-id="${CSS.escape(id)}"]`,
        ) ?? null;
      const pathOf = new Map(map.regions.map((r) => [r.id, r.path]));
      const clear = (attr: string) =>
        svgRef.current
          ?.querySelectorAll(`[${attr}]`)
          .forEach((el) => el.removeAttribute(attr));
      return {
        start(candidateIds: string[]) {
          const svg = svgRef.current;
          if (!svg) return;
          clear("data-candidate");
          clear("data-landed");
          for (const id of candidateIds) regionEl(id)?.setAttribute("data-candidate", "");
          svg.dataset.draw = "spinning";
        },
        light(regionId: string | null) {
          // SVG 는 z-index 가 없으므로 강조는 맨 위의 별도 path 로 그린다.
          const lit = litRef.current;
          if (!lit) return;
          lit.setAttribute("d", (regionId && pathOf.get(regionId)) || "");
        },
        land(regionId: string) {
          this.light(regionId);
          regionEl(regionId)?.setAttribute("data-landed", "");
          if (svgRef.current) svgRef.current.dataset.draw = "landed";
        },
        end() {
          this.light(null);
          clear("data-candidate");
          clear("data-landed");
          delete svgRef.current?.dataset.draw;
        },
      };
    }, [map.regions]);

    useImperativeHandle(ref, () => ({ focusArea, focusBounds, reset, draw }), [
      focusArea,
      focusBounds,
      reset,
      draw,
    ]);

    const challenge = challengeId
      ? (map.regions.find((r) => r.id === challengeId) ?? null)
      : null;

    const selected = selectedId
      ? (map.regions.find((r) => r.id === selectedId) ??
        map.groups.find((g) => g.id === selectedId) ??
        null)
      : null;

    return (
      <div className="relative h-full w-full">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${map.width} ${map.height}`}
          preserveAspectRatio="xMidYMid meet"
          className="travel-map h-full w-full touch-none select-none"
          data-zoom="overview"
          role="img"
          aria-label="여행 지도"
          onClick={(e) => {
            if (e.target === svgRef.current) onSelect(null);
          }}
        >
          <defs>
            <filter id="selected-shadow" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#000" floodOpacity="0.35" />
            </filter>
          </defs>
          <g ref={viewportRef}>
            <AreasLayer
              className="regions-layer"
              areas={map.regions}
              fills={fills}
              onSelect={onSelect}
              onHover={setHovered}
            />
            <AreasLayer
              className="groups-layer"
              areas={map.groups}
              fills={fills}
              onSelect={onSelect}
              onHover={setHovered}
            />
            <path className="level1-borders" d={map.level1Borders} />
            <path className="country-outline" d={map.outline} />
            <path ref={litRef} className="draw-lit" d="" />
            {challenge && (
              <path key={`challenge-${challenge.id}`} className="region-challenge" d={challenge.path} />
            )}
            {selected && (
              <path
                key={`selected-${selected.id}`}
                className="region-selected"
                d={selected.path}
                filter="url(#selected-shadow)"
              />
            )}
            <RegionLabels ref={labelsRef} regions={map.regions} />
          </g>
        </svg>

        <div className="pointer-events-none absolute left-3 top-3 min-h-8">
          {hovered && (
            <Card padding={1.5} elevation="low">
              <HStack gap={1} paddingInline={1}>
                {hovered.parentName && (
                  <Text color="secondary">{hovered.parentName}</Text>
                )}
                <Text weight="semibold">{hovered.name}</Text>
                {hovered.kind === "group" && (
                  <Text color="secondary">
                    · {hovered.memberIds.length}개 구
                  </Text>
                )}
              </HStack>
            </Card>
          )}
        </div>

        {!isControlsHidden && (
          <div className="absolute bottom-3 right-3">
            <Card padding={1} elevation="low">
              <VStack gap={0.5}>
                {/* 터치 기기는 두 손가락으로 확대·축소하므로 전체 보기만 둔다. */}
                {hasFinePointer && (
                  <>
                    <IconButton
                      label="확대"
                      variant="ghost"
                      icon={<Icon icon={Plus} />}
                      onClick={() => zoomBy(1.6)}
                    />
                    <IconButton
                      label="축소"
                      variant="ghost"
                      icon={<Icon icon={Minus} />}
                      onClick={() => zoomBy(1 / 1.6)}
                    />
                  </>
                )}
                <IconButton
                  label="전체 보기"
                  variant="ghost"
                  icon={<Icon icon={Scan} />}
                  onClick={reset}
                />
              </VStack>
            </Card>
          </div>
        )}
      </div>
    );
  },
);

interface AreasLayerProps {
  className: string;
  areas: MapArea[];
  fills: Map<string, AreaFill>;
  onSelect: (area: MapArea) => void;
  onHover: (area: MapArea | null) => void;
}

const AreasLayer = memo(function AreasLayer({
  className,
  areas,
  fills,
  onSelect,
  onHover,
}: AreasLayerProps) {
  return (
    <g className={className}>
      {areas.map((a) => {
        const fill = fills.get(a.id);
        const clipId = `clip-${a.id}`;
        const rect = fill && coverRect(a.bounds, fill.width, fill.height, fill.crop);
        return (
          <g
            key={a.id}
            className="region"
            data-id={a.id}
            data-state={fill ? "visited" : "unvisited"}
            data-grouped={a.kind === "region" && a.groupId ? "" : undefined}
            onClick={() => onSelect(a)}
            // 터치에서는 탭할 때마다 hover 카드가 떠서 남으므로 마우스일 때만 쓴다.
            onPointerEnter={(e) => e.pointerType === "mouse" && onHover(a)}
            onPointerLeave={(e) => e.pointerType === "mouse" && onHover(null)}
          >
            <title>{`${a.parentName ?? ""} ${a.name}`.trim()}</title>
            <path className="region-base" d={a.path} />
            {fill && rect && (
              <>
                <clipPath id={clipId}>
                  <path d={a.path} />
                </clipPath>
                {/* 비율을 직접 계산해 배치하므로 preserveAspectRatio 는 none */}
                <image
                  className="region-photo"
                  href={fill.url}
                  x={rect.x}
                  y={rect.y}
                  width={rect.width}
                  height={rect.height}
                  preserveAspectRatio="none"
                  clipPath={`url(#${clipId})`}
                />
              </>
            )}
            <path className="region-outline" d={a.path} />
          </g>
        );
      })}
    </g>
  );
});

/**
 * 지역 이름. 표시 여부와 글자 크기는 줌할 때 DOM 에서 직접 바꾸므로,
 * hover 등으로 지도가 다시 그려져도 250여 개 text 를 다시 만들지 않게 memo 로 분리한다.
 */
const RegionLabels = memo(
  forwardRef<SVGGElement, { regions: CountryMap["regions"] }>(function RegionLabels(
    { regions },
    ref,
  ) {
    return (
      <g ref={ref} className="region-labels">
        {regions.map((r) => (
          <text
            key={r.id}
            x={r.centroid[0]}
            y={r.centroid[1]}
            data-min-scale={labelMinScale(r.name, r.bounds)}
            style={{ display: "none" }}
          >
            {r.name}
          </text>
        ))}
      </g>
    );
  }),
);
