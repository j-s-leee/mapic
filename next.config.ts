import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 같은 네트워크의 휴대폰 등에서 `npm run dev` 서버에 IP 로 접속할 수 있도록
  // 사설망 주소와 mDNS 이름(*.local)을 허용한다. 개발 서버에만 적용된다.
  // 허용하지 않으면 개발 전용 리소스가 막혀 화면이 로딩 상태에서 멈춘다.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  // 개발 표시(N 배지)가 기본 위치(왼쪽 아래)에서 휴대폰의 사진 등록 버튼을 가려 위로 옮긴다.
  devIndicators: { position: "top-left" },
};

export default nextConfig;
