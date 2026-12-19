# mapic

> 내가 여행한 지역을 내가 찍은 사진으로 하나씩 채워 완성해가는 지도.

대한민국 시/군/구(250개) 지도에서 지역을 누르면 그 지역에서 찍은 사진 목록이 열리고,
고른 사진이 지역의 실제 경계 모양으로 잘려 지도를 채웁니다.

## 실행

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 지도/지역 판정 테스트 (vitest)
npm run lint
npm run build
```

### 휴대폰에서 개발 서버 접속하기

같은 Wi-Fi 의 휴대폰에서 `http://<컴퓨터 IP>:3000` 으로 접속할 수 있습니다
(`npm run dev` 가 출력하는 `Network:` 주소).

- Next.js 개발 서버는 기본적으로 다른 주소에서 오는 개발용 요청(HMR 웹소켓 등)을 막아,
  허용하지 않으면 화면이 로딩 표시에서 멈춥니다. `next.config.ts` 의 `allowedDevOrigins` 에
  사설망 주소(192.168.\*.\*, 10.\*.\*.\*, 172.\*.\*.\*)와 `*.local` 을 허용해 두었습니다.
  다른 주소(예: 터널 서비스)로 접속한다면 그 호스트 이름을 추가하세요.
- `http://IP` 접속은 브라우저가 "보안 연결"로 보지 않아 **현재 위치 찾기와 공유 시트는 동작하지 않습니다**
  (이미지 저장, 직접 선택은 됨). 이 기능까지 확인하려면 `npm run dev:https` 로 HTTPS 개발 서버를 띄우고
  `https://<컴퓨터 IP>:3000` 으로 접속해 인증서 경고를 한 번 통과하세요.

## 지금 되는 것 (Phase 1 + 사진 등록 일부)

| 기능 | 상태 |
| --- | --- |
| 대한민국 시/군/구 지도 (SVG + GeoJSON), 시/도 경계 강조 | ✅ |
| 지역 상태: 미방문 / 방문(사진 채움) / 선택 / hover | ✅ |
| 지역 클릭 → 사진 목록(bottom sheet, 데스크톱은 side panel) | ✅ |
| 사진 선택 → [지도에 적용] → clipPath 로 지역을 사진으로 채움 | ✅ |
| 대표 사진 변경·해제, 새로고침 후 유지 | ✅ (IndexedDB) |
| 줌/팬, 지역 클릭 시 해당 지역으로 이동, 확대 시 지역 이름 표시 | ✅ |
| 줌 단계: 서울·수원 등은 줌 아웃 시 대표 사진 한 장, 줌 인 시 구 단위로 | ✅ |
| 사진이 지역을 항상 꽉 채움 + 사진 위치/확대 조정 | ✅ |
| 헤더 "기록" 시트: 시/도별 진행, 시/도를 누르면 해당 지역으로 이동 | ✅ |
| 시/도 완성 트로피 + 축하, 다음 목표(거의 다 채운 시/도), 기념 단계(10·30·50·100…곳) | ✅ |
| 시/도 남은 빈칸에서만 뽑기 | ✅ |
| **다음 여행지 뽑기**: 안 가본 지역 중 한 곳을 지도 룰렛 연출로 뽑기 | ✅ |
| 거주지 설정 (현재 위치 또는 직접 선택) + 근교 50km / 당일치기 120km / 전국 범위 | ✅ |
| 뽑은 곳을 "도전 중"으로 표시, 사진으로 채우면 도전 완료 | ✅ |
| 공유 이미지: 뽑기 결과 / 내 여행 지도 / 시/도 트로피 (기기에서 생성, 업로드 없음, 사진 가리기 가능) | ✅ |
| 뽑은 여행지를 캘린더에 추가 (.ics 파일 · Google 캘린더) | ✅ |
| 사진 여러 장 한 번에 등록 + 비어 있는 지역 자동 채우기 | ✅ |
| 뽑기 결과 링크 공유 (`/d/{지역 ID}`, 미리보기 이미지, [나도 뽑아보기]) | ✅ |
| 백업 파일(ZIP) 저장·복원, 브라우저 저장소 보존 요청 | ✅ |
| 사진 업로드 → EXIF GPS → 지역 자동 지정 | ✅ (브라우저에서 처리) |
| GPS 없는 사진은 지역 직접 선택 | ✅ |
| 간단한 여행 통계 (방문 지역 수, 방문율, 사진 수, 시/도별) | ✅ |
| 샘플 사진 (지역별 6장, 핵심 인터랙션 검증용) | ✅ |
| Google 로그인, Supabase 저장, R2 업로드 | ⏳ Phase 2·4 |

현재 모든 데이터는 브라우저의 IndexedDB 에 저장됩니다. 업로드한 사진은 브라우저에서
WebP 원본(긴 변 2048px)과 지도용 썸네일(640px)로 변환해 저장합니다. 변환할 때 EXIF(GPS 포함)가
빠지고, 촬영 위치 좌표는 지역 판정에만 쓰고 저장하지 않습니다.

브라우저는 저장 공간이 부족하거나(Safari 는 한동안 쓰지 않으면) 사이트 데이터를 지울 수 있어,
첫 사진을 등록할 때 저장소 보존을 요청합니다. "기록" 시트에서 백업 파일(ZIP: manifest.json +
WebP 사진)을 저장하고 다른 기기·브라우저에서 복원할 수 있습니다. 복원은 지금 기록을 지우지 않고
없는 것만 더합니다.

### 뽑기 결과 링크

- `/d/{지역 ID}` (예: `/d/KR-34030`). 지역만 담고 거주지·거리·사진은 담지 않는다
- 메신저 미리보기 이미지(`opengraph-image`)는 지역마다 처음 요청될 때 만들고 캐시한다
- [나도 다음 여행지 뽑기]는 `/?draw=1` 로 첫 화면의 뽑기 설정을 바로 연다
- 미리보기 이미지의 절대 주소는 `NEXT_PUBLIC_SITE_URL`(없으면 Vercel 배포 주소)을 기준으로 한다

## 구조

```
public/geo/kr-sigungu.topo.json   대한민국 시/군/구 경계 (KOSTAT 2018, TopoJSON)
src/lib/geo/
  countries.ts    국가 설정 (Country → Level 1 → Level 2). 국가 추가는 여기에
  load.ts         TopoJSON → 지역 목록, 그룹(합친 경계), SVG path, 시/도 경계선
  locate.ts       GPS 좌표 → 지역 판정 (point-in-polygon)
src/lib/photos/process.ts         EXIF 추출(exifr) + WebP 리사이즈
src/lib/travel/
  types.ts        Photo / RegionSelection / TravelRepository
  local-repository.ts             IndexedDB 구현 (Phase 1)
  crop.ts         사진이 지역을 덮는 배치 계산 + 위치 조정 값
  samples.ts      샘플 사진 생성
  use-travel.ts   화면 상태 훅
src/components/
  travel-map.tsx  지도 (clipPath 채우기, d3-zoom)
  region-panel.tsx                지역 사진 목록 / 대표 사진 지정
  crop-editor.tsx                 사진 위치 조정 (드래그, 확대)
  draw/                           다음 여행지 뽑기 (설정, 연출, 결과 카드, 효과음, 거주지)
src/lib/draw/draw.ts              뽑기 후보·거리 범위·회전 순서
  upload-dialog.tsx               사진 등록 (GPS 자동 / 수동 지역 선택)
src/lib/share/                    결과 이미지 그리기(canvas) · 저장 · 공유
  theme-colors.ts                 결과 이미지 색을 Astryx 토큰에서 읽기
src/app/providers.tsx             Astryx <Theme> (stone 테마)
src/astryx-themes.ts              `npx astryx theme add` 가 만든 테마 목록 (직접 수정하지 않음)
supabase/migrations/0001_init.sql users · regions · photos · region_selections + RLS
```

### UI: Astryx (stone 테마)

화면 UI 는 [Astryx](https://www.npmjs.com/package/@astryxdesign/core) 컴포넌트로 만들고,
테마는 `@astryxdesign/theme-stone`, 색은 테마 기본값을 그대로 씁니다(별도 브랜드 색 없음).

- 앱 틀: `AppShell` + `TopNav`, 데스크톱 오른쪽 `LayoutPanel`, 모바일 `BottomSheet`
- 사진 고르기 `SelectableCardGroup`, 지역 검색 `Selector`, 업로드 `FileInput`, 확인 `AlertDialog` 등
- 스타일은 `src/app/globals.css` 의 레이어 순서(`reset → theme → base → astryx → components → utilities`)로
  Tailwind 와 함께 쓰며, Tailwind 색 클래스는 Astryx 토큰(`bg-body`, `text-secondary` …)을 씁니다.
- **예외:** 지도 SVG, 결과 이미지 canvas, 뽑기 슬롯 애니메이션은 좌표·도형을 직접 다루므로 직접 그립니다.
  대신 색은 모두 Astryx 토큰(CSS 변수)에서 가져와 테마·다크 모드를 따라갑니다.

### 지도 → 사진 채우기

```
TopoJSON ─ topojson-client ─▶ GeoJSON Feature (지역 1개)
        ─ d3-geo (평면 투영) ─▶ SVG path
        ─ <clipPath> ─▶ <image preserveAspectRatio="xMidYMid slice">
```

지역 범위(bounding box)를 사진으로 덮고 지역 path 로 잘라 경계 모양대로 보이게 합니다.
사진 배치는 `crop.ts` 의 `coverRect` 가 직접 계산하며, 위치·확대 값과 관계없이 항상
지역 범위 전체를 덮습니다. 위치 조정 값은 대표 사진 지정(`region_selections`)에 함께 저장됩니다.

### 줌 단계와 그룹

특별시·광역시의 자치구(서울 25개 구 등)와 일반구가 있는 시(수원시, 창원시 등)는
그룹으로 묶입니다. 화면 배율이 낮을 때(`data-zoom="overview"`)는 그룹 하나에 대표 사진
한 장을 보여주고, 확대하면(`detail`) 구 단위로 나뉩니다. 그룹 대표 사진은 직접 지정할 수 있고,
지정하지 않으면 가장 최근에 지정한 구의 사진을 씁니다. 그룹 기준은
`countries.ts` 의 `groupOf` 에 있습니다. 방문 통계는 시/군/구 단위로만 셉니다.
좁은 영역이므로 구면 투영 대신 기준 위도의 cos 값으로 경도를 보정한 평면 투영을 사용해
GeoJSON ring 방향 문제를 피합니다.

### 다음 여행지 뽑기

```
설정(거주지·범위) → 준비(가본 곳 어둡게, 후보 강조) → 회전(빛이 지도를 돌며 감속)
  → 확정(맥박 효과 + 확대) → 결과 카드(슬롯처럼 이름 공개) → [다시 뽑기 1회] / [여기로 갈래요]
```

- 후보: 대표 사진이 없는 시/군/구. 거주지 자체는 제외 (`src/lib/draw/draw.ts`)
- 거리: 지역 경위도 중심점 사이의 직선거리. 실제 이동 시간이 아니므로 추후 교통 데이터로 보완 가능
- 회전 순서: 후보를 지도 중심 기준 각도로 정렬해 크게 돌고, 마지막엔 결과의 가까운 이웃을
  먼 순서로 스친 뒤 멈춘다. 30칸, 칸마다 45ms → 460ms 로 감속
- 연출은 React 리렌더 없이 SVG 속성만 바꾼다 (`TravelMapHandle.draw`)
- 효과음은 Web Audio 로 생성(끌 수 있음), 모바일은 진동. 움직임 줄이기 설정이면 바로 결과
- 거주지는 좌표 없이 시/군/구 ID 만 이 기기에 저장한다. 현재 위치는 지역을 찾는 데만 쓴다

### 공유 이미지

- 카드 종류 (`src/lib/share/cards.ts`)
  - 뽑기 결과: 결과 카드의 [이미지 공유]
  - 내 여행 지도: 기록 시트, 기념 단계 알림
  - 시/도: 기록 시트의 다음 목표(진행 중)·완성한 시/도(트로피), 완성 축하 화면
- 형식 선택 → PNG 미리보기 → [이미지 저장] / [공유하기]
  - 인스타그램 피드: 1080×1350 (4:5)
  - 인스타그램 스토리: 1080×1920 (9:16). 위·아래 약 250px 은 인스타그램 UI 가 덮으므로 비워 둔다
  - 웹에서는 인스타그램 스토리 편집기를 직접 열 수 없다(앱 전용 기능). 공유 시트에서 Instagram → 스토리를 고른다
- 이미지는 canvas 로 기기 안에서 그린다. 지도에 채운 대표 사진, 후보 범위, 뽑힌 지역, 확대 원,
  "가본 곳 n / 250" 이 들어간다. 서버 업로드가 없어 비용·프라이버시 부담이 없다
- [공유하기]는 Web Share API 로 파일을 넘길 수 있는 브라우저(주로 모바일, HTTPS)에서만 보이고,
  안 되면 이미지 저장으로 대신한다
- "집에서 거리"는 사는 곳을 짐작할 수 있어 기본으로 빼고, 사용자가 켤 때만 넣는다
- "내 사진 가리기"를 켜면 가본 곳을 단색으로 칠하고 사진은 불러오지도 않는다 (선택은 기억)

### 여행 기록 (시/도 완성)

- 기록은 저장하지 않고 채운 지역에서 매번 계산한다 (`src/lib/travel/progress.ts`). 사진을 해제하면 기록도 돌아간다
- 다음 목표: 시작한 시/도 중 남은 곳이 가장 적은 곳. [남은 곳 뽑기]는 그 시/도의 빈칸에서만 뽑는다
- 사진을 채워 시/도를 새로 완성하면 축하 화면과 트로피 공유를 띄운다

### 캘린더에 추가

- [여기로 갈래요] 뒤 알림, 또는 도전 중인 지역의 패널에서 출발일·일정(당일/1박/2박)을 고른다
- 캘린더 파일(.ics, 종일 일정, 전날 알림)은 기기에서 만들고, Google 캘린더는 일정 추가 화면을 연다

### 저장소 교체

화면은 `TravelRepository` 인터페이스에만 의존합니다. Phase 2 에서 `LocalTravelRepository`
대신 Supabase(메타데이터) + R2(이미지, 브라우저에서 변환해 바로 업로드) 구현을 추가하고
`use-travel.ts` 의 `getRepository()` 만 바꾸면 됩니다. 업로드·비공개 저장·여러 기기·함께 쓰는
지도·보안·비용 설계는 [docs/phase-2-storage-and-sharing.md](docs/phase-2-storage-and-sharing.md)
에 있고, `supabase/migrations/0001_init.sql` 은 그 설계를 반영하기 전의 초안입니다.

### 지역 ID

`{국가코드}-{행정구역코드}` 형식입니다 (예: `KR-31050` 부천시). 현재 코드는
KOSTAT 2018 시군구 코드이며 앞 두 자리가 시/도입니다.

## 로드맵

1. ~~핵심 UI 검증: 지도 → 지역 클릭 → 사진 선택 → 영역 채우기~~
2. 실제 사진: R2 업로드(브라우저 변환 → presigned URL), 비공개 버킷 + 서명 URL, Supabase 등록
   ([설계](docs/phase-2-storage-and-sharing.md))
3. ~~GPS/EXIF 지역 자동 판정~~ (브라우저 버전 완료, 서버 측 검증 예정)
4. 계정: Google 로그인, 여러 기기 동기화(로그인 시 이 기기 기록 이전), 내 여행 지도, 함께 채우는 지도 (커플·친구·가족이 지도 하나를 같이 채우거나,
   서로의 지도를 겹쳐 "둘 다 안 가본 곳"에서 뽑기. 초대 링크로 사용자가 사용자를 데려오는 구조)
5. 여행 통계 (기본 통계는 선반영)
6. 공유: `/travel/{username}`, 짧은 공유 링크 `/s/{id}`(내 사진이 든 미리보기, 유입 측정)
7. 모바일 앱 (React Native / Expo)

## 데이터 출처

시/군/구 경계: [southkorea/southkorea-maps](https://github.com/southkorea/southkorea-maps)
(통계청 2018 행정구역 경계, 단순화 TopoJSON).
