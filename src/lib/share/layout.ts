/** 공유 이미지 배치 계산. 캔버스 없이 테스트할 수 있도록 분리했다. */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 비율을 유지하며 (srcW × srcH) 크기를 box 안 가운데에 맞춘다. */
export function fitInto(srcW: number, srcH: number, box: Box) {
  const scale = Math.min(box.width / srcW, box.height / srcH);
  return {
    scale,
    dx: box.x + (box.width - srcW * scale) / 2,
    dy: box.y + (box.height - srcH * scale) / 2,
  };
}

/**
 * 주어진 너비 안에 들어가는 가장 큰 글자 크기.
 * measure(size) 는 그 크기에서의 글자 너비를 돌려준다.
 */
export function fitFontSize(
  measure: (size: number) => number,
  maxWidth: number,
  maxSize: number,
  minSize: number,
) {
  for (let size = maxSize; size > minSize; size -= 2)
    if (measure(size) <= maxWidth) return size;
  return minSize;
}
