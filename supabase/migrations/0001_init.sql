-- mapic 초기 스키마 (Phase 2 ~ 4 에서 사용)
-- 초안: Phase 2 를 시작할 때 docs/phase-2-storage-and-sharing.md 의 변경(객체 키, 좌표 삭제,
-- content_hash, 함께 쓰는 지도)을 반영한 마이그레이션을 새로 만든다.
-- 이미지 파일은 Cloudflare R2 에 저장하고, DB 에는 URL/키만 저장한다.
--   R2: users/{userId}/photos/{photoId}/original.webp
--       users/{userId}/photos/{photoId}/thumbnail.webp

create table public.users (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  username    text unique,
  avatar_url  text,
  created_at  timestamptz not null default now()
);

-- 지역 기본 정보. 경계(GeoJSON)는 정적 파일(public/geo)로 관리한다.
-- id 는 국가 간 유일하도록 "{country_code}-{code}" 형식 (예: KR-31050)
-- group 은 줌 아웃 시 하나로 보이는 묶음이다 (예: 수원시 KR-31010).
--   특별시·광역시 묶음은 level1 행(KR-11)을 그대로 쓴다.
--   level2 의 parent_id 는 묶음이 있으면 묶음, 없으면 level1 을 가리킨다.
create table public.regions (
  id            text primary key,
  country_code  char(2) not null,
  code          text not null,
  name          text not null,
  level         text not null check (level in ('level1', 'group', 'level2')),
  parent_id     text references public.regions (id),
  created_at    timestamptz not null default now(),
  unique (country_code, code)
);

create table public.photos (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users (id) on delete cascade,
  image_url      text not null,
  thumbnail_url  text not null,
  width          int,
  height         int,
  latitude       double precision,
  longitude      double precision,
  region_id      text references public.regions (id),
  region_source  text not null default 'manual' check (region_source in ('gps', 'manual')),
  camera         text,
  file_name      text,
  taken_at       timestamptz,
  created_at     timestamptz not null default now()
);

create index photos_user_region_idx on public.photos (user_id, region_id);

-- 사용자가 지역(또는 묶음)에 지정한 대표 사진 (사용자 × 지역 당 1개)
-- crop_*: 지역 안에서 사진이 보이는 위치 (0~1) 와 확대 배율 (1~5)
create table public.region_selections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  region_id   text not null references public.regions (id),
  photo_id    uuid not null references public.photos (id) on delete cascade,
  crop_x      real not null default 0.5 check (crop_x between 0 and 1),
  crop_y      real not null default 0.5 check (crop_y between 0 and 1),
  crop_zoom   real not null default 1 check (crop_zoom between 1 and 5),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, region_id)
);

-- 거주지: 근교·당일치기 뽑기의 기준. 좌표는 저장하지 않고 시/군/구만 저장한다.
alter table public.users
  add column home_region_id text references public.regions (id);

-- 다음 여행지 뽑기로 정한 도전. 그 지역에 대표 사진을 지정하면 completed_at 이 채워진다.
create table public.destination_challenges (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users (id) on delete cascade,
  region_id     text not null references public.regions (id),
  draw_range    text not null check (draw_range in ('nearby', 'daytrip', 'nationwide')),
  drawn_at      timestamptz not null default now(),
  completed_at  timestamptz
);

-- 사용자당 진행 중인 도전은 하나
create unique index destination_challenges_active_idx
  on public.destination_challenges (user_id) where completed_at is null;

-- ---------- Row Level Security ----------

alter table public.users enable row level security;
alter table public.regions enable row level security;
alter table public.photos enable row level security;
alter table public.region_selections enable row level security;
alter table public.destination_challenges enable row level security;

create policy "regions are public" on public.regions
  for select using (true);

create policy "users read own profile" on public.users
  for select using (auth.uid() = id);
create policy "users update own profile" on public.users
  for update using (auth.uid() = id);

create policy "photos owner all" on public.photos
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "selections owner all" on public.region_selections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "challenges owner all" on public.destination_challenges
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 대표 사진은 같은 사용자의, 그 지역(또는 묶음에 속한 지역)의 사진이어야 한다.
create or replace function public.check_region_selection()
returns trigger language plpgsql as $$
begin
  if not exists (
    select 1 from public.photos p
    join public.regions r on r.id = p.region_id
    where p.id = new.photo_id
      and p.user_id = new.user_id
      and (r.id = new.region_id or r.parent_id = new.region_id)
  ) then
    raise exception 'photo % does not belong to region % of user %',
      new.photo_id, new.region_id, new.user_id;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger region_selections_check
  before insert or update on public.region_selections
  for each row execute function public.check_region_selection();
