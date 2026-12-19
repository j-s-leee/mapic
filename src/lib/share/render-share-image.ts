import type { AreaFill } from "@/components/travel-map";
import type { Bounds, CountryMap, MapArea, RegionShape } from "@/lib/geo/types";
import { coverRect } from "@/lib/travel/crop";
import { cardText, type CardText, type ShareCard } from "./cards";
import { fitFontSize, fitInto, type Box } from "./layout";
import { readShareColors, withAlpha, type ShareColors } from "./theme-colors";

export type ShareFormat = "feed" | "story";

interface ShareLayout {
  width: number;
  height: number;
  /** 첫 줄("다음 여행지 · …")의 글자 기준선 */
  headerTop: number;
  mapBox: Box;
  /** 하단 "가본 곳 · mapic" 줄의 글자 기준선 */
  footerY: number;
  insetRadius: number;
}

const PAD = 72;

/**
 * 피드: 4:5 세로. 피드에서 잘리지 않는 가장 큰 비율.
 * 스토리: 9:16 전체 화면. 위쪽(프로필·진행 막대)과 아래쪽(메시지 입력창) 약 250px 은
 * 인스타그램 UI 가 덮으므로 글자와 지도를 그 안쪽에만 둔다.
 */
export const SHARE_LAYOUTS: Record<ShareFormat, ShareLayout> = {
  feed: {
    width: 1080,
    height: 1350,
    headerTop: 170,
    mapBox: { x: PAD, y: 470, width: 1080 - PAD * 2, height: 740 },
    footerY: 1286,
    insetRadius: 150,
  },
  story: {
    width: 1080,
    height: 1920,
    headerTop: 330,
    mapBox: { x: PAD, y: 630, width: 1080 - PAD * 2, height: 900 },
    footerY: 1630,
    insetRadius: 170,
  },
};

export interface ShareImageInput {
  map: CountryMap;
  /** 지도와 같은 대표 사진 (영역 ID → 사진) */
  fills: Map<string, AreaFill>;
  card: ShareCard;
  visitedCount: number;
  format: ShareFormat;
  /** 내 사진 대신 단색으로 칠한다 (사진을 보이고 싶지 않을 때). 사진은 불러오지도 않는다. */
  hidePhotos?: boolean;
}

/**
 * 공유 이미지의 색. 렌더할 때마다 현재 Astryx 테마 토큰(라이트 모드)에서 읽는다.
 * 지역 경계선과 확대 원 배경은 페이지 배경색을 쓴다.
 */
type Palette = ShareColors & {
  regionStroke: string;
  sea: string;
  visited: string;
};
let C = {} as Palette;

/** 공유 카드를 PNG 이미지로 그린다. 모든 작업은 브라우저 안에서 끝난다. */
export async function renderShareImage(input: ShareImageInput): Promise<Blob> {
  const layout = SHARE_LAYOUTS[input.format];
  const { width, height } = layout;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("이미지를 만들 수 없는 브라우저예요");

  const colors = readShareColors();
  C = {
    ...colors,
    regionStroke: colors.background,
    sea: colors.background,
    // 사진을 가렸을 때 가본 곳의 색. 빈칸(연한 회색)과 뽑힌 곳(강조색) 사이의 진하기.
    visited: withAlpha(colors.accent, 0.42),
  };
  const images = input.hidePhotos
    ? new Map<string, HTMLImageElement | null>()
    : await loadImages(input.fills);
  const font = fontFamily("--font-family-body");
  const headingFont = fontFamily("--font-family-heading");
  const text = cardText(
    input.card,
    input.visitedCount,
    input.map.regions.length,
  );
  await loadFonts(text, font, headingFont);

  ctx.fillStyle = C.background;
  ctx.fillRect(0, 0, width, height);

  const { card } = input;
  if (card.kind === "draw") drawDrawMap(ctx, input, card, images, layout);
  else if (card.kind === "map") drawWholeMap(ctx, input, images, layout);
  else drawLevel1Map(ctx, input, card, images, layout);
  const medal = card.kind === "level1" && card.visited === card.total;
  drawHeader(ctx, text, font, headingFont, layout, medal ? MEDAL_SPACE : 0);
  if (medal)
    drawMedal(ctx, width - PAD - 78, layout.headerTop + 96, headingFont);
  drawFooter(ctx, input, font, headingFont, layout);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("이미지를 만들지 못했어요")),
      "image/png",
    ),
  );
}

/**
 * 그릴 글자가 든 글꼴 조각을 미리 받는다. Pretendard 는 글자 범위별로 나뉜 파일(dynamic subset)이라
 * 화면에 아직 나오지 않은 글자는 받기 전이고, 캔버스는 받기를 기다려 주지 않는다.
 * 가변 글꼴이라 굵기마다 따로 받을 필요는 없다.
 */
async function loadFonts(card: CardText, font: string, headingFont: string) {
  if (!document.fonts) return;
  const text = [
    "가본 곳 / mapic 완성 0123456789",
    card.kicker,
    card.parent ?? "",
    card.title,
    card.sub,
  ].join(" ");
  try {
    await Promise.all([
      document.fonts.load(`500 32px ${font}`, text),
      document.fonts.load(`800 32px ${headingFont}`, text),
    ]);
  } catch {
    // 못 받은 글자는 대체 글꼴로 그린다.
  }
  await document.fonts.ready;
}

/** 테마의 글꼴 목록(--font-family-*). */
function fontFamily(token: string) {
  const host =
    document.querySelector<HTMLElement>("[data-astryx-theme]") ?? document.body;
  const family =
    getComputedStyle(host).getPropertyValue(token).trim() ||
    getComputedStyle(host).fontFamily;
  return family || "sans-serif";
}

/** 대표 사진을 모두 불러온다. 실패한 사진은 빼고 그린다. */
async function loadImages(fills: Map<string, AreaFill>) {
  const urls = new Set([...fills.values()].map((f) => f.url));
  const entries = await Promise.all(
    [...urls].map(
      (url) =>
        new Promise<[string, HTMLImageElement | null]>((resolve) => {
          const img = new Image();
          img.onload = () => resolve([url, img]);
          img.onerror = () => resolve([url, null]);
          img.src = url;
        }),
    ),
  );
  return new Map(entries);
}

interface View {
  scale: number;
  dx: number;
  dy: number;
}

/** 지도를 주어진 배율·위치로 그린다. 전국 지도와 확대 원에 함께 쓴다. */
interface LayerOptions {
  /** 강조할 지역 (뽑힌 곳) */
  target?: RegionShape;
  /** 뽑기 후보 (빈칸을 조금 진하게) */
  candidateIds?: Set<string>;
  /** 이 시/도 밖은 흐리게 */
  focusLevel1?: string;
}

function drawMapLayer(
  ctx: CanvasRenderingContext2D,
  input: ShareImageInput,
  images: Map<string, HTMLImageElement | null>,
  { scale, dx, dy }: View,
  { target, candidateIds, focusLevel1 }: LayerOptions = {},
) {
  const { map, fills } = input;
  const px = (n: number) => n / scale;

  const photoOf = (id: string) => {
    const fill = fills.get(id);
    const img = fill && images.get(fill.url);
    return fill && img ? { fill, img } : null;
  };
  /** 가본 곳(대표 사진이 있는 곳). 사진을 가리면 단색으로 칠한다. */
  const isVisited = (id: string) =>
    input.hidePhotos ? fills.has(id) : photoOf(id) !== null;
  const level1OfGroup = new Map(
    map.groups.map((g) => [
      g.id,
      map.regions.find((r) => r.id === g.memberIds[0])?.parentId ?? null,
    ]),
  );
  const outside = (area: MapArea) =>
    !!focusLevel1 &&
    (area.kind === "region" ? area.parentId : level1OfGroup.get(area.id)) !==
      focusLevel1;
  const paint = (area: MapArea, path: Path2D) => {
    ctx.globalAlpha = outside(area) ? 0.3 : 1;
    paintArea(area, path);
    ctx.globalAlpha = 1;
  };
  const paintArea = (area: MapArea, path: Path2D) => {
    if (input.hidePhotos && fills.has(area.id)) {
      ctx.fillStyle = C.visited;
      ctx.fill(path);
      return;
    }
    const photo = photoOf(area.id);
    if (photo) {
      const r = coverRect(
        area.bounds,
        photo.fill.width,
        photo.fill.height,
        photo.fill.crop,
      );
      ctx.save();
      ctx.clip(path);
      ctx.drawImage(photo.img, r.x, r.y, r.width, r.height);
      ctx.restore();
      return;
    }
    ctx.fillStyle = candidateIds?.has(area.id) ? C.candidate : C.unvisited;
    ctx.fill(path);
  };

  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, dx, dy);
  ctx.lineJoin = "round";

  // 지도의 전국 보기와 같이, 사진이 있는 그룹(서울특별시 등)은 하나로 그린다.
  const filledGroups = map.groups.filter((g) => isVisited(g.id));
  const filledGroupIds = new Set(filledGroups.map((g) => g.id));
  const strokes: Path2D[] = [];
  for (const r of map.regions) {
    if (r.groupId && filledGroupIds.has(r.groupId)) continue;
    const path = new Path2D(r.path);
    paint(r, path);
    strokes.push(path);
  }
  for (const g of filledGroups) {
    const path = new Path2D(g.path);
    paint(g, path);
    strokes.push(path);
  }

  ctx.strokeStyle = C.regionStroke;
  ctx.lineWidth = px(1.2);
  for (const path of strokes) ctx.stroke(path);

  ctx.strokeStyle = C.level1Stroke;
  ctx.lineWidth = px(1.6);
  ctx.stroke(new Path2D(map.level1Borders));

  if (target) {
    // 뽑힌 지역
    const targetPath = new Path2D(target.path);
    ctx.fillStyle = C.accent;
    ctx.fill(targetPath);
    ctx.strokeStyle = C.background;
    ctx.lineWidth = px(2);
    ctx.stroke(targetPath);
  }
  ctx.restore();
}

/** 내 여행 지도 전체 */
function drawWholeMap(
  ctx: CanvasRenderingContext2D,
  input: ShareImageInput,
  images: Map<string, HTMLImageElement | null>,
  layout: ShareLayout,
) {
  drawMapLayer(
    ctx,
    input,
    images,
    fitInto(input.map.width, input.map.height, layout.mapBox),
  );
}

/** 시/도 하나를 지도 칸에 꽉 차게 확대하고, 바깥은 흐리게 그린다. */
function drawLevel1Map(
  ctx: CanvasRenderingContext2D,
  input: ShareImageInput,
  card: Extract<ShareCard, { kind: "level1" }>,
  images: Map<string, HTMLImageElement | null>,
  layout: ShareLayout,
) {
  const [[x0, y0], [x1, y1]] = padBounds(card.level1.bounds, 0.08);
  const fit = fitInto(x1 - x0, y1 - y0, layout.mapBox);
  const view = {
    scale: fit.scale,
    dx: fit.dx - x0 * fit.scale,
    dy: fit.dy - y0 * fit.scale,
  };
  const { x, y, width, height } = layout.mapBox;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 36);
  ctx.clip();
  drawMapLayer(ctx, input, images, view, { focusLevel1: card.level1.id });
  ctx.restore();
}

function padBounds([[x0, y0], [x1, y1]]: Bounds, ratio: number): Bounds {
  const p = Math.max(x1 - x0, y1 - y0) * ratio;
  return [
    [x0 - p, y0 - p],
    [x1 + p, y1 + p],
  ];
}

/** 메달이 차지하는 가로 폭 (제목이 겹치지 않게 비운다) */
const MEDAL_SPACE = 190;

/** 시/도 완성 메달 */
function drawMedal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  font: string,
) {
  const r = 70;
  ctx.save();
  // 리본
  ctx.fillStyle = withAlpha(C.accent, 0.75);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * 18, y + r * 0.6);
    ctx.lineTo(x + side * 46, y + r + 46);
    ctx.lineTo(x + side * 24, y + r + 34);
    ctx.lineTo(x + side * 10, y + r + 54);
    ctx.lineTo(x - side * 4, y + r * 0.7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.shadowColor = C.shadow;
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = C.accent;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.beginPath();
  ctx.arc(x, y, r - 10, 0, Math.PI * 2);
  ctx.strokeStyle = withAlpha(C.onAccent, 0.6);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = C.onAccent;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 40px ${font}`;
  ctx.fillText("완성", x, y + 2);
  ctx.restore();
}

/** 뽑기 결과: 전국 지도 + 뽑힌 곳 확대 원 */
function drawDrawMap(
  ctx: CanvasRenderingContext2D,
  input: ShareImageInput,
  card: Extract<ShareCard, { kind: "draw" }>,
  images: Map<string, HTMLImageElement | null>,
  layout: ShareLayout,
) {
  const { map } = input;
  const { target } = card;
  const options = { target, candidateIds: card.candidateIds };
  const view = fitInto(map.width, map.height, layout.mapBox);
  drawMapLayer(ctx, input, images, view, options);

  const [cx, cy] = target.centroid;
  const tx = view.dx + cx * view.scale;
  const ty = view.dy + cy * view.scale;
  drawRings(ctx, tx, ty);

  // 전국 지도에서는 작은 지역이 잘 안 보이므로, 지도 옆 빈 곳에 확대 원을 붙인다.
  const inset = insetCircle(tx, ty, layout.mapBox, layout.insetRadius);
  const [[x0, y0], [x1, y1]] = target.bounds;
  const span = Math.max(x1 - x0, y1 - y0);
  // 지역 주변이 함께 보이도록 지름에 지역 크기의 약 3배를 담는다 (전국 지도의 3~30배).
  const scale = Math.min(
    Math.max((inset.r * 2) / (span * 3), view.scale * 3),
    view.scale * 30,
  );
  const zoomed = { scale, dx: inset.x - cx * scale, dy: inset.y - cy * scale };

  // 지역과 확대 원을 잇는 선
  const angle = Math.atan2(ty - inset.y, tx - inset.x);
  ctx.save();
  ctx.strokeStyle = withAlpha(C.accent, 0.7);
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 8]);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(
    inset.x + Math.cos(angle) * inset.r,
    inset.y + Math.sin(angle) * inset.r,
  );
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = C.shadow;
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.arc(inset.x, inset.y, inset.r, 0, Math.PI * 2);
  ctx.fillStyle = C.background;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(inset.x, inset.y, inset.r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = C.sea;
  ctx.fillRect(inset.x - inset.r, inset.y - inset.r, inset.r * 2, inset.r * 2);
  drawMapLayer(ctx, input, images, zoomed, options);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(inset.x, inset.y, inset.r, 0, Math.PI * 2);
  ctx.strokeStyle = C.background;
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = C.accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  drawPin(ctx, inset.x, inset.y);
}

/**
 * 확대 원의 위치. 지도는 가운데 정렬되지만 서쪽 섬들 때문에 오른쪽(동해) 여백이 더 넓으므로
 * 오른쪽에 두고, 울릉도처럼 지역이 그 아래에 깔릴 때만 왼쪽으로 옮긴다.
 */
function insetCircle(tx: number, ty: number, box: Box, r: number) {
  const right = box.x + box.width - r - 8;
  const x = tx < right - r - 24 ? right : box.x + r + 8;
  const y = Math.min(Math.max(ty, box.y + r + 8), box.y + box.height - r - 8);
  return { x, y, r };
}

function drawRings(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  for (const [r, alpha] of [
    [44, 0.14],
    [24, 0.28],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(C.accent, alpha);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = C.accent;
  ctx.fill();
  ctx.strokeStyle = C.background;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  // 핀: 지역 중심을 가리키는 물방울 모양
  const head = 24;
  const hy = y - 58;
  ctx.shadowColor = C.shadow;
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.bezierCurveTo(
    x - 8,
    hy + head * 0.9,
    x - head,
    hy + head * 0.5,
    x - head,
    hy,
  );
  ctx.arc(x, hy, head, Math.PI, 0);
  ctx.bezierCurveTo(
    x + head,
    hy + head * 0.5,
    x + 8,
    hy + head * 0.9,
    x,
    y - 4,
  );
  ctx.closePath();
  ctx.fillStyle = C.accent;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = C.background;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, hy, 9, 0, Math.PI * 2);
  ctx.fillStyle = C.background;
  ctx.fill();
  ctx.restore();
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  text: CardText,
  font: string,
  headingFont: string,
  { width, headerTop: top }: ShareLayout,
  /** 오른쪽에 메달 자리를 비운다 */
  reserveRight = 0,
) {
  const maxWidth = width - PAD * 2;
  const titleWidth = maxWidth - reserveRight;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  ctx.fillStyle = C.accent;
  ctx.font = `700 30px ${font}`;
  ctx.fillText(text.kicker, PAD, top);

  if (text.parent) {
    ctx.fillStyle = C.muted;
    ctx.font = `500 40px ${font}`;
    ctx.fillText(text.parent, PAD, top + 76);
  }

  const titleSize = fitFontSize(
    (size) => {
      ctx.font = `800 ${size}px ${headingFont}`;
      return ctx.measureText(text.title).width;
    },
    titleWidth,
    112,
    56,
  );
  ctx.fillStyle = C.foreground;
  ctx.font = `800 ${titleSize}px ${headingFont}`;
  ctx.fillText(text.title, PAD - 4, top + 186);

  ctx.fillStyle = C.muted;
  ctx.font = `500 32px ${font}`;
  ctx.fillText(text.sub, PAD, top + 250, maxWidth);
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  input: ShareImageInput,
  font: string,
  headingFont: string,
  { width, footerY: y }: ShareLayout,
) {
  const total = input.map.regions.length;

  ctx.fillStyle = C.border;
  ctx.fillRect(PAD, y - 66, width - PAD * 2, 2);

  ctx.textAlign = "left";
  ctx.fillStyle = C.muted;
  ctx.font = `500 30px ${font}`;
  const label = "가본 곳 ";
  ctx.fillText(label, PAD, y);
  const lw = ctx.measureText(label).width;
  ctx.fillStyle = C.foreground;
  ctx.font = `700 30px ${font}`;
  ctx.fillText(`${input.visitedCount} / ${total}`, PAD + lw, y);

  ctx.textAlign = "right";
  ctx.fillStyle = C.accent;
  ctx.font = `800 44px ${headingFont}`;
  ctx.fillText("mapic", width - PAD, y + 4);
}
