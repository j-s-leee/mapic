import type { Bounds } from "@/lib/geo/types";

/**
 * 지역 안에서 사진이 보이는 위치.
 * x, y: 사진이 영역보다 넘치는 부분 중 어디를 보여줄지 (0 = 왼쪽/위, 1 = 오른쪽/아래)
 * zoom: 영역을 꽉 채우는 최소 배율 대비 확대 배율 (1 이상)
 */
export interface PhotoCrop {
  x: number;
  y: number;
  zoom: number;
}

export const DEFAULT_CROP: PhotoCrop = { x: 0.5, y: 0.5, zoom: 1 };
export const MAX_CROP_ZOOM = 5;

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

export function normalizeCrop(crop: Partial<PhotoCrop> | null | undefined): PhotoCrop {
  return {
    x: clamp(crop?.x ?? DEFAULT_CROP.x, 0, 1),
    y: clamp(crop?.y ?? DEFAULT_CROP.y, 0, 1),
    zoom: clamp(crop?.zoom ?? DEFAULT_CROP.zoom, 1, MAX_CROP_ZOOM),
  };
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 사진이 영역(bounds)을 빈틈 없이 덮도록 배치할 사각형을 계산한다.
 * crop 값과 관계없이 결과 사각형은 항상 bounds 를 완전히 포함한다.
 */
export function coverRect(
  bounds: Bounds,
  imageWidth: number,
  imageHeight: number,
  crop: PhotoCrop = DEFAULT_CROP,
): Rect {
  const [[x0, y0], [x1, y1]] = bounds;
  // 경계선 안티에일리어싱으로 생기는 틈을 막기 위해 살짝 여유를 둔다.
  const bleed = Math.max(x1 - x0, y1 - y0) * 0.01;
  const bx = x0 - bleed;
  const by = y0 - bleed;
  const bw = x1 - x0 + bleed * 2;
  const bh = y1 - y0 + bleed * 2;
  const iw = imageWidth > 0 ? imageWidth : 1;
  const ih = imageHeight > 0 ? imageHeight : 1;
  const { x, y, zoom } = normalizeCrop(crop);
  const scale = Math.max(bw / iw, bh / ih) * zoom;
  const width = iw * scale;
  const height = ih * scale;
  return {
    x: bx - (width - bw) * x,
    y: by - (height - bh) * y,
    width,
    height,
  };
}

/**
 * 영역 좌표계에서 사진을 (dx, dy) 만큼 끌었을 때의 새 crop.
 */
export function panCrop(
  crop: PhotoCrop,
  rect: Rect,
  bounds: Bounds,
  dx: number,
  dy: number,
): PhotoCrop {
  const [[x0, y0], [x1, y1]] = bounds;
  const overflowX = rect.width - (x1 - x0);
  const overflowY = rect.height - (y1 - y0);
  return normalizeCrop({
    ...crop,
    x: overflowX > 0 ? crop.x - dx / overflowX : crop.x,
    y: overflowY > 0 ? crop.y - dy / overflowY : crop.y,
  });
}
