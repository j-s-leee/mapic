import "./globals.css"; // 가장 먼저: CSS 레이어 순서를 선언한다

import type { Metadata, Viewport } from "next";
import { Providers } from "./providers";

/**
 * 링크 미리보기 이미지 등 절대 주소가 필요한 메타데이터의 기준 주소.
 * NEXT_PUBLIC_SITE_URL 을 정하지 않으면 Vercel 배포 주소, 그것도 없으면 개발 서버 주소를 쓴다.
 */
function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL)
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: "mapic · 여행 지도 사진 기록",
  description:
    "내가 여행한 지역을 내가 찍은 사진으로 하나씩 채워 완성해가는 지도",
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
