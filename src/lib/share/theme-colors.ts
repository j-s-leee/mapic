/**
 * 공유 이미지에 쓸 색을 현재 Astryx 테마 토큰에서 읽어온다.
 * 토큰 값은 light-dark() 라서 canvas 에 바로 쓸 수 없으므로, 라이트 모드로 고정한
 * 임시 요소에 칠해 브라우저가 계산한 실제 색을 받아온다.
 * 공유 이미지는 화면 모드와 상관없이 항상 라이트 모드로 만든다.
 */

const TOKENS = {
  background: "--color-background-body",
  surface: "--color-background-surface",
  foreground: "--color-text-primary",
  muted: "--color-text-secondary",
  border: "--color-border",
  accent: "--color-accent",
  onAccent: "--color-on-accent",
  unvisited: "--color-background-muted",
  candidate: "--color-accent-muted",
  level1Stroke: "--color-border-control",
  shadow: "--color-shadow",
} as const;

export type ShareColors = Record<keyof typeof TOKENS, string>;

/** 테마를 읽지 못할 때(테스트 등)와 서버에서 그리는 미리보기 이미지에 쓰는 stone 라이트 값 */
export const STONE_LIGHT: ShareColors = {
  background: "#f0f0f7",
  surface: "#ffffff",
  foreground: "#25252a",
  muted: "#5e5e64",
  border: "#e2e2e8",
  accent: "#25252a",
  onAccent: "#ffffff",
  unvisited: "#e2e2e8",
  candidate: "rgba(37, 37, 42, 0.08)",
  level1Stroke: "#848489",
  shadow: "rgba(37, 37, 42, 0.18)",
};

export function readShareColors(): ShareColors {
  const host =
    document.querySelector<HTMLElement>("[data-astryx-theme]") ?? document.body;
  const probe = document.createElement("span");
  probe.style.colorScheme = "light";
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  host.appendChild(probe);
  try {
    const result = { ...STONE_LIGHT };
    for (const [key, token] of Object.entries(TOKENS)) {
      probe.style.color = "";
      probe.style.color = `var(${token})`;
      const value = getComputedStyle(probe).color;
      // 토큰이 없으면 color 가 상속값(빈 문자열 또는 기본색)이 되므로 대체값을 쓴다.
      if (value && probe.style.color)
        result[key as keyof ShareColors] = value;
    }
    return result;
  } finally {
    probe.remove();
  }
}

/** rgb()/rgba()/#hex 색에 투명도를 곱한다. */
export function withAlpha(color: string, alpha: number) {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  const rgb = color.match(/rgba?\(([^)]+)\)/);
  if (!rgb) return color;
  const [r, g, b, a = "1"] = rgb[1].split(/[\s,/]+/).filter(Boolean);
  return `rgba(${r}, ${g}, ${b}, ${Number(a) * alpha})`;
}
