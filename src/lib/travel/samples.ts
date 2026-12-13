import type { Photo } from "./types";

/**
 * Phase 1 핵심 인터랙션 검증용 샘플 사진.
 * 외부 이미지 서비스에 의존하지 않도록 지역마다 결정적인 풍경 일러스트(SVG)를 생성한다.
 */
export const SAMPLES_PER_REGION = 6;
export const SAMPLE_WIDTH = 800;
export const SAMPLE_HEIGHT = 600;
const SAMPLE_PREFIX = "sample:";

export function isSamplePhotoId(id: string) {
  return id.startsWith(SAMPLE_PREFIX);
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function random(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

const PALETTES = [
  // 하늘 위, 하늘 아래, 해, 먼 산, 가까운 산, 전경
  ["#fbc2a4", "#f7e1c4", "#fff3d6", "#b88b9e", "#7d5a7a", "#3e2f4a"], // 노을
  ["#7ec8e3", "#d9f1f7", "#fffbe8", "#7fb5a4", "#3f8a74", "#1f4d3e"], // 초여름
  ["#1e2a4a", "#51507a", "#f6e7b0", "#34365c", "#23254a", "#11132b"], // 밤
  ["#ffd9a0", "#ffeecf", "#fff8e1", "#e59f71", "#b8614a", "#6b3232"], // 가을
  ["#a7c7e7", "#eef4fb", "#ffffff", "#b9c7d6", "#8497ab", "#4b5d70"], // 겨울
  ["#9ad0c2", "#e8f6ef", "#fffdf0", "#5fa8b5", "#2e7d8c", "#16505e"], // 바다
];

function landscapeSvg(seed: string) {
  const rnd = random(hash(seed));
  const [skyTop, skyBottom, sun, far, near, front] =
    PALETTES[Math.floor(rnd() * PALETTES.length)];
  const W = SAMPLE_WIDTH;
  const H = SAMPLE_HEIGHT;
  const ridge = (base: number, amp: number, steps: number) => {
    const pts: string[] = [`0,${H}`];
    for (let i = 0; i <= steps; i++) {
      const x = (W / steps) * i;
      const y = base - rnd() * amp;
      pts.push(`${x.toFixed(0)},${y.toFixed(0)}`);
    }
    pts.push(`${W},${H}`);
    return pts.join(" ");
  };
  const sunX = 120 + rnd() * 560;
  const sunY = 120 + rnd() * 140;
  const sunR = 40 + rnd() * 40;
  const water = rnd() > 0.5;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyBottom}"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#s)"/>
<circle cx="${sunX.toFixed(0)}" cy="${sunY.toFixed(0)}" r="${sunR.toFixed(0)}" fill="${sun}" opacity="0.9"/>
<polygon points="${ridge(360, 160, 7)}" fill="${far}"/>
<polygon points="${ridge(440, 120, 11)}" fill="${near}"/>
${
  water
    ? `<rect y="480" width="${W}" height="120" fill="${far}" opacity="0.75"/><rect y="500" width="${W}" height="4" fill="${sun}" opacity="0.5"/><rect y="530" width="${W}" height="3" fill="${sun}" opacity="0.35"/>`
    : `<polygon points="${ridge(530, 60, 5)}" fill="${front}"/>`
}
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function samplePhotosFor(regionId: string): Photo[] {
  return Array.from({ length: SAMPLES_PER_REGION }, (_, i) => ({
    id: `${SAMPLE_PREFIX}${regionId}:${i}`,
    regionId,
    latitude: null,
    longitude: null,
    takenAt: null,
    createdAt: new Date(0).toISOString(),
    width: SAMPLE_WIDTH,
    height: SAMPLE_HEIGHT,
    regionSource: "manual",
    camera: null,
    fileName: `sample-${i + 1}.svg`,
    sample: true,
  }));
}

export function sampleImageUrl(photoId: string) {
  return landscapeSvg(photoId);
}
