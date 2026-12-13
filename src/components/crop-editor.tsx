"use client";

import { Move, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { MapArea } from "@/lib/geo/types";
import {
  coverRect,
  DEFAULT_CROP,
  MAX_CROP_ZOOM,
  normalizeCrop,
  panCrop,
  type PhotoCrop,
} from "@/lib/travel/crop";
import { Button } from "./ui/button";

interface CropEditorProps {
  area: MapArea;
  url: string;
  imageWidth: number;
  imageHeight: number;
  initial: PhotoCrop | undefined;
  saving: boolean;
  onCancel: () => void;
  onSave: (crop: PhotoCrop) => void;
}

/**
 * 지역 모양 안에서 사진 위치를 조정한다.
 * 지역 밖으로 잘려 나가는 부분은 흐리게 보여주고, 끌어서 이동 / 슬라이더·휠로 확대한다.
 * 어떤 값이든 사진은 항상 지역을 빈틈 없이 덮는다.
 */
export function CropEditor({
  area,
  url,
  imageWidth,
  imageHeight,
  initial,
  saving,
  onCancel,
  onSave,
}: CropEditorProps) {
  const [crop, setCrop] = useState<PhotoCrop>(normalizeCrop(initial));
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);

  const [[x0, y0], [x1, y1]] = area.bounds;
  const pad = Math.max(x1 - x0, y1 - y0) * 0.12;
  const viewBox = `${x0 - pad} ${y0 - pad} ${x1 - x0 + pad * 2} ${y1 - y0 + pad * 2}`;
  const rect = coverRect(area.bounds, imageWidth, imageHeight, crop);
  const clipId = `crop-editor-${area.id}`;

  // 휠 확대는 페이지 스크롤을 막아야 하므로 passive: false 로 직접 등록한다.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setCrop((c) =>
        normalizeCrop({ ...c, zoom: c.zoom * Math.exp(-e.deltaY * 0.0015) }),
      );
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  const toUnits = (px: number) => {
    const ctm = svgRef.current?.getScreenCTM();
    return ctm ? px / ctm.a : 0;
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Move className="size-3.5" /> 사진을 끌어서 지도에 보일 부분을 고르세요
      </p>
      <svg
        ref={svgRef}
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        className="min-h-0 w-full flex-1 cursor-grab touch-none rounded-xl bg-muted active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = toUnits(e.clientX - d.x);
          const dy = toUnits(e.clientY - d.y);
          drag.current = { ...d, x: e.clientX, y: e.clientY };
          setCrop((c) =>
            panCrop(
              c,
              coverRect(area.bounds, imageWidth, imageHeight, c),
              area.bounds,
              dx,
              dy,
            ),
          );
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        role="application"
        aria-label="사진 위치 조정"
      >
        <defs>
          <clipPath id={clipId}>
            <path d={area.path} />
          </clipPath>
        </defs>
        {/* 지역 밖으로 잘려 나가는 부분 */}
        <image
          href={url}
          {...rect}
          preserveAspectRatio="none"
          opacity={0.28}
        />
        <image
          href={url}
          {...rect}
          preserveAspectRatio="none"
          clipPath={`url(#${clipId})`}
        />
        <path
          d={area.path}
          fill="none"
          stroke="var(--region-selected)"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      <label className="flex items-center gap-3 text-xs text-muted-foreground">
        확대
        <input
          type="range"
          min={1}
          max={MAX_CROP_ZOOM}
          step={0.01}
          value={crop.zoom}
          onChange={(e) =>
            setCrop((c) => normalizeCrop({ ...c, zoom: Number(e.target.value) }))
          }
          className="flex-1 accent-primary"
          aria-label="사진 확대"
        />
        <span className="w-10 text-right tabular-nums">{crop.zoom.toFixed(1)}×</span>
      </label>

      <div className="flex gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="처음 위치로"
          title="처음 위치로"
          onClick={() => setCrop(DEFAULT_CROP)}
        >
          <RotateCcw />
        </Button>
        <div className="flex-1" />
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          취소
        </Button>
        <Button onClick={() => onSave(crop)} disabled={saving}>
          위치 저장
        </Button>
      </div>
    </div>
  );
}
