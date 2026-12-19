import { defineTheme } from "@astryxdesign/core/theme";
import { stoneTheme } from "@astryxdesign/theme-stone/built";

/**
 * mapic 테마: stone 을 그대로 쓰고 글꼴만 Pretendard 로 바꾼다.
 * 화면 글자가 대부분 한글이라 본문·제목 모두 Pretendard 를 쓴다.
 * 글꼴 파일은 mapic.fonts.css 가 pretendard 패키지의 dynamic subset CSS 로 불러온다.
 * 코드 글꼴은 따로 받지 않고 시스템 고정폭 글꼴을 쓴다.
 */
const PRETENDARD_FALLBACKS =
  '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Segoe UI", Roboto, sans-serif';

export const mapicTheme = defineTheme({
  name: "mapic",
  extends: stoneTheme,
  typography: {
    body: { family: "Pretendard Variable", fallbacks: PRETENDARD_FALLBACKS },
    heading: { family: "Pretendard Variable", fallbacks: PRETENDARD_FALLBACKS },
    code: { family: "ui-monospace", fallbacks: '"SF Mono", Monaco, Consolas, monospace' },
  },
});
