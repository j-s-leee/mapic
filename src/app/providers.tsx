"use client";

import { Theme } from "@astryxdesign/core/theme";
import { defaultThemeSlug, themes } from "../astryx-themes";

/** 앱 전체에 Astryx 테마(mapic: stone + Pretendard)를 적용한다. 라이트/다크는 OS 설정을 따른다. */
export function Providers({ children }: { children: React.ReactNode }) {
  return <Theme theme={themes[defaultThemeSlug]}>{children}</Theme>;
}
