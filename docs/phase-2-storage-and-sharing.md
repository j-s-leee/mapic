# Phase 2: 사진 저장·여러 기기·함께 쓰는 지도·링크 공유 설계

Phase 1(이 기기 브라우저 저장)을 계정 기반 서버 저장으로 옮길 때의 결정 사항이다.
`supabase/migrations/0001_init.sql` 은 아래 내용을 반영하기 전의 초안이므로, Phase 2 를
시작할 때 이 문서대로 고친 마이그레이션을 새로 만든다.

## Phase 1 에서 이미 정한 것

- 촬영 위치 좌표는 지역 판정에만 쓰고 저장하지 않는다. 사진 파일도 브라우저에서 WebP 로
  다시 만들 때 EXIF(GPS 포함)가 빠진다. → 서버에도 좌표를 보내지 않는다.
- 브라우저에 저장소 보존을 요청하고(`navigator.storage.persist()`), 백업 파일(ZIP)로
  옮길 수 있다. 백업 형식(`src/lib/backup/backup.ts`)은 로그인 후 서버로 옮길 때의 입력으로도 쓴다.
- 뽑기 결과 링크(`/d/{지역 ID}`)는 지역만 담는다. 거주지·거리·사진은 담지 않는다.

## 1. 업로드: 서버 변환 없이 R2 로 바로 올린다

변환(긴 변 2048px 원본, 640px 썸네일, WebP)은 이미 브라우저에서 한다. 서버에서 Sharp 로
다시 변환하지 않는다 (서버 연산·트래픽 비용, 원본 사진이 서버를 지나가는 위험을 없앤다).

```
브라우저: 변환 → 내용 해시(SHA-256) 계산
  → POST /api/photos/upload-url {hash, sizes}      서버: 한도 확인, presigned PUT URL 2개 발급
  → PUT R2 (original, thumbnail)                   브라우저가 R2 에 직접 올린다
  → POST /api/photos/complete {id}                 서버: 객체 존재·크기·WebP 시그니처 확인 후 등록
```

- presigned PUT 은 Content-Type(image/webp)과 Content-Length 를 서명에 넣고 짧게(5분) 유효하게 한다.
- 등록 확인에서 실패하거나 일정 시간 안에 complete 가 오지 않은 객체는 정리 작업이 지운다.

## 2. 비공개 버킷과 서명 URL

- R2 버킷은 공개하지 않는다. DB 에는 공개 URL 대신 **객체 키**만 저장한다
  (`image_key`, `thumbnail_key`). 키에는 사용자 ID 를 넣지 않고 추측할 수 없는 사진 ID 만 쓴다:
  `p/{photoId}/original.webp`.
- 이미지를 볼 때 서버가 권한을 확인하고 짧게(1시간) 유효한 GET URL 을 발급한다.
  지도 썸네일은 목록을 받을 때 한꺼번에 발급하고 그동안 브라우저가 캐시한다.
- 스키마 변경: `photos.image_url`·`thumbnail_url` → `image_key`·`thumbnail_key`,
  `latitude`·`longitude` 삭제, `content_hash text not null` + `unique (user_id, content_hash)` 추가.

## 3. 여러 기기

- 로그인하면 이 기기의 기록을 서버로 한 번 옮긴다 (백업 형식 그대로 읽어 업로드).
  이후 IndexedDB 는 오프라인·빠른 표시용 캐시로만 쓰고, 기준은 서버다.
- 같은 사진을 두 기기에서 가져와도 `content_hash` 로 한 번만 올라간다 (업로드 전 해시로 확인).
- 대표 사진이 두 기기에서 다르게 바뀌면 `updated_at` 이 늦은 쪽이 이긴다
  (`region_selections` 는 이미 사용자 × 지역 당 한 행).
- `TravelRepository` 구현만 바꾼다 (`SupabaseTravelRepository`). `getImage`·`restore` 는
  마이그레이션과 백업에 그대로 쓴다.

## 4. 함께 쓰는 지도와 함께 뽑기

```sql
maps (id, name, owner_id, created_at)
map_members (map_id, user_id, role check (role in ('owner','editor','viewer')), joined_at)
map_invites (token, map_id, created_by, expires_at, max_uses, uses)
```

- 대표 사진(`region_selections`)과 도전(`destination_challenges`)은 사용자 대신 `map_id` 에
  묶는다. 개인 지도도 멤버가 한 명인 지도로 다룬다.
- RLS 는 "그 지도의 멤버인가"로 판단한다 (`exists (select 1 from map_members …)`).
- **다른 멤버에게는 그 지도의 대표로 지정된 사진의 썸네일만** 서명 URL 로 내준다.
  사진 목록 전체·원본은 본인만 볼 수 있다.
- 함께 뽑기: 뽑기를 서버에서 한 번 실행하고 결과를 `destination_challenges` 에 기록한 뒤
  Supabase Realtime 으로 멤버에게 알린다 (각자 뽑으면 결과가 달라진다).
  후보는 "멤버 모두 안 가본 곳" 또는 "한 명이라도 안 가본 곳" 중에서 고른다.
- 초대 링크는 만료·사용 횟수를 두고, 멤버 내보내기 시 그 멤버의 사진이 대표인 지역은 비운다.

## 5. 보안·운영

- 사용자별 한도: 사진 2,000장(약 1.2GB), 업로드 URL 발급 분당 횟수 제한.
- 삭제: DB 의 `on delete cascade` 는 R2 객체를 지우지 않는다. 사진·계정 삭제 시
  삭제 대기 테이블에 키를 넣고 정리 작업(cron)이 R2 에서 지운다.
- 공개 페이지(`/travel/{username}`, 사진이 든 공유 링크)를 열면 신고 접수와 비공개 전환을 둔다.
- 서비스 키(R2 쓰기 키, Supabase service role)는 서버 환경 변수에만 둔다.

## 6. 링크 공유 확장

- 지금: `/d/{지역 ID}` 와 지역 미리보기 이미지 (지역마다 처음 요청 때 만들어 캐시).
- Phase 2: 짧은 링크 `/s/{id}` 와 `shares` 테이블 (카드 종류, 지역, 통계 스냅샷, 만든 사람,
  조회 수, 비활성화 여부). 사용자가 동의하면 공유 카드 이미지를 공개 객체로 올려
  미리보기에 내 사진이 든 지도를 쓴다. 링크로 들어와 가입한 사용자에 `ref` 를 기록해
  공유 → 유입을 측정한다. 함께 뽑기 초대도 같은 구조로 만든다.

## 운영 비용 (공개 가격 기준 대략치, 시작 전에 다시 확인)

| 항목 | 기준 | 1,000명 | 10,000명 |
|---|---|---|---|
| R2 저장 | 사용자당 약 170MB (300장), $0.015/GB·월, 10GB 무료 | 약 $2~3/월 | 약 $25/월 |
| R2 요청·전송 | 쓰기 $4.50/백만, 읽기 $0.36/백만, 전송 무료 | $1 미만 | 수 달러 |
| Supabase | 메타데이터만 | 무료 | Pro $25/월 |
| 미리보기 이미지 | 지역(약 250개)당 한 번 생성 후 캐시 | 거의 0 | 거의 0 |

비용이 크게 늘어나는 경우는 서버에서 이미지를 변환하거나 이미지를 앱 서버를 거쳐 보낼
때뿐이다. 위 1·2 로 둘 다 피한다.
