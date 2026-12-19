import "./globals.css"; // 가장 먼저: CSS 레이어 순서를 선언한다

import type { Metadata, Viewport } from "next";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "mapic · 여행 지도 사진 기록",
  description: "내가 여행한 지역을 내가 찍은 사진으로 하나씩 채워 완성해가는 지도",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
