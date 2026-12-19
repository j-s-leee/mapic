"use client";

import { LayerProvider } from "@astryxdesign/core/Layer";
import { Theme } from "@astryxdesign/core/theme";
import { defaultThemeSlug, themes } from "../astryx-themes";

/**
 * 지도 아래에 떠 있는 버튼 줄(다음 여행지 뽑기·사진 등록)의 높이.
 * 알림이 그 버튼들을 가리지 않도록 그만큼 위에 띄운다.
 */
const FLOATING_BAR_HEIGHT = 72;

/** 앱 전체에 Astryx 테마(mapic: stone + Pretendard)를 적용한다. 라이트/다크는 OS 설정을 따른다. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={themes[defaultThemeSlug]}>
      <LayerProvider toast={{ inset: { bottom: FLOATING_BAR_HEIGHT } }}>
        {children}
      </LayerProvider>
    </Theme>
  );
}
