"use client";

import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import { LayerProvider } from "@astryxdesign/core/Layer";
import koKR from "@astryxdesign/core/locales/ko-KR.generated.js";
import { Theme } from "@astryxdesign/core/theme";
import { defaultThemeSlug, themes } from "../astryx-themes";

/** 앱 전체에 Astryx 테마(mapic: stone + Pretendard)를 적용한다. 라이트/다크는 OS 설정을 따른다. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    // Astryx 기본 문구(날짜 표기·닫기 등)도 한국어로 쓴다.
    <InternationalizationProvider locale="ko-KR" messages={{ "ko-KR": koKR }}>
      <Theme theme={themes[defaultThemeSlug]}>
        {/* 알림은 위에 띄운다. 아래에는 뽑기·사진 등록 버튼과 바텀시트의 버튼들이 있다. */}
        <LayerProvider toast={{ position: "topEnd" }}>{children}</LayerProvider>
      </Theme>
    </InternationalizationProvider>
  );
}
