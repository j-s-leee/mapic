"use client";

import { select } from "d3-selection";
import "d3-transition";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { Minus, Plus, Scan } from "lucide-react";
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { CountryMap, RegionShape } from "@/lib/geo/types";
import { Button } from "./ui/button";

export interface TravelMapHandle {
  focusRegion: (region: RegionShape) => void;
  reset: () => void;
}

interface TravelMapProps {
  map: CountryMap;
  /** regionId → 지도에 채울 이미지 URL (VISITED 상태) */
  fills: Map<string, string>;
  selectedId: string | null;
  onSelect: (region: RegionShape | null) => void;
}

const MAX_ZOOM = 40;
/** 화면상 배율이 이 값 이상일 때 지역 이름을 표시 */
const LABEL_MIN_SCREEN_SCALE = 2;
const LABEL_FONT_PX = 11;

/**
 * GeoJSON → SVG path → clipPath 로 대표 사진을 지역 경계 안에 채우는 여행 지도.
 *
 * 지역 상태
 *  - UNVISITED: 기본 영역 색
 *  - VISITED:   대표 사진으로 채움
 *  - SELECTED:  강조 테두리
 *  - HOVER:     CSS :hover 로 처리 (리렌더 없음)
 */
export const TravelMap = forwardRef<TravelMapHandle, TravelMapProps>(
  function TravelMap({ map, fills, selectedId, onSelect }, ref) {
    const svgRef = useRef<SVGSVGElement>(null);
    const viewportRef = useRef<SVGGElement>(null);
    const labelsRef = useRef<SVGGElement>(null);
    const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
    const [hovered, setHovered] = useState<RegionShape | null>(null);

    useEffect(() => {
      const svg = svgRef.current;
      if (!svg) return;
      const behavior = zoom<SVGSVGElement, unknown>()
        .scaleExtent([1, MAX_ZOOM])
        .translateExtent([
          [0, 0],
          [map.width, map.height],
        ])
        .on("zoom", (event) => {
          const t = event.transform;
          viewportRef.current?.setAttribute("transform", t.toString());
          const labels = labelsRef.current;
          if (labels) {
            // viewBox → 화면 픽셀 배율까지 반영해 글자 크기를 화면 기준으로 고정한다.
            const fit = Math.min(
              svg.clientWidth / map.width,
              svg.clientHeight / map.height,
            );
            const screenScale = t.k * fit;
            labels.style.display =
              screenScale >= LABEL_MIN_SCREEN_SCALE ? "" : "none";
            labels.style.fontSize = `${LABEL_FONT_PX / screenScale}px`;
          }
        });
      zoomRef.current = behavior;
      select(svg).call(behavior).on("dblclick.zoom", null);
      return () => {
        select(svg).on(".zoom", null);
      };
    }, [map.width, map.height]);

    const focusRegion = useCallback(
      (region: RegionShape) => {
        const svg = svgRef.current;
        const behavior = zoomRef.current;
        if (!svg || !behavior) return;
        const [[x0, y0], [x1, y1]] = region.bounds;
        const scale = Math.max(
          1,
          Math.min(
            8,
            0.4 / Math.max((x1 - x0) / map.width, (y1 - y0) / map.height),
          ),
        );
        const t = zoomIdentity
          .translate(map.width / 2, map.height / 2)
          .scale(scale)
          .translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
        select(svg).transition().duration(650).call(behavior.transform, t);
      },
      [map.width, map.height],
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

    useImperativeHandle(ref, () => ({ focusRegion, reset }), [focusRegion, reset]);

    const selected = selectedId
      ? map.regions.find((r) => r.id === selectedId) ?? null
      : null;

    return (
      <div className="relative h-full w-full">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${map.width} ${map.height}`}
          preserveAspectRatio="xMidYMid meet"
          className="travel-map h-full w-full touch-none select-none"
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
            <RegionsLayer
              regions={map.regions}
              fills={fills}
              onSelect={onSelect}
              onHover={setHovered}
            />
            <path className="level1-borders" d={map.level1Borders} />
            <path className="country-outline" d={map.outline} />
            {selected && (
              <path
                key={selected.id}
                className="region-selected"
                d={selected.path}
                filter="url(#selected-shadow)"
              />
            )}
            <g ref={labelsRef} className="region-labels" style={{ display: "none" }}>
              {map.regions.map((r) => (
                <text key={r.id} x={r.centroid[0]} y={r.centroid[1]}>
                  {r.name}
                </text>
              ))}
            </g>
          </g>
        </svg>

        <div className="pointer-events-none absolute left-3 top-3 min-h-8">
          {hovered && (
            <div className="rounded-full bg-background/90 px-3 py-1.5 text-sm shadow-sm ring-1 ring-border backdrop-blur">
              <span className="text-muted-foreground">{hovered.parentName} </span>
              <span className="font-medium">{hovered.name}</span>
            </div>
          )}
        </div>

        <div className="absolute bottom-3 right-3 flex flex-col gap-1 rounded-xl bg-background/90 p-1 shadow-sm ring-1 ring-border backdrop-blur">
          <Button variant="ghost" size="icon" aria-label="확대" onClick={() => zoomBy(1.6)}>
            <Plus />
          </Button>
          <Button variant="ghost" size="icon" aria-label="축소" onClick={() => zoomBy(1 / 1.6)}>
            <Minus />
          </Button>
          <Button variant="ghost" size="icon" aria-label="전체 보기" onClick={reset}>
            <Scan />
          </Button>
        </div>
      </div>
    );
  },
);

interface RegionsLayerProps {
  regions: RegionShape[];
  fills: Map<string, string>;
  onSelect: (region: RegionShape) => void;
  onHover: (region: RegionShape | null) => void;
}

const RegionsLayer = memo(function RegionsLayer({
  regions,
  fills,
  onSelect,
  onHover,
}: RegionsLayerProps) {
  return (
    <g>
      {regions.map((r) => {
        const fill = fills.get(r.id);
        const [[x0, y0], [x1, y1]] = r.bounds;
        const clipId = `clip-${r.id}`;
        return (
          <g
            key={r.id}
            className="region"
            data-state={fill ? "visited" : "unvisited"}
            onClick={() => onSelect(r)}
            onMouseEnter={() => onHover(r)}
            onMouseLeave={() => onHover(null)}
          >
            <title>{`${r.parentName ?? ""} ${r.name}`}</title>
            <path className="region-base" d={r.path} />
            {fill && (
              <>
                <clipPath id={clipId}>
                  <path d={r.path} />
                </clipPath>
                <image
                  className="region-photo"
                  href={fill}
                  x={x0}
                  y={y0}
                  width={x1 - x0}
                  height={y1 - y0}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#${clipId})`}
                />
              </>
            )}
            <path className="region-outline" d={r.path} />
          </g>
        );
      })}
    </g>
  );
});
