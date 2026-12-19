"use client";

import { AppShell } from "@astryxdesign/core/AppShell";
import { Banner } from "@astryxdesign/core/Banner";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Layout, LayoutPanel } from "@astryxdesign/core/Layout";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { useToast } from "@astryxdesign/core/Toast";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import {
  CalendarPlus,
  Flag,
  ImagePlus,
  MapPinOff,
  PartyPopper,
  Share2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_COUNTRY } from "@/lib/geo/countries";
import { loadCountryMap } from "@/lib/geo/load";
import type {
  CountryMap,
  Level1Area,
  MapArea,
  RegionShape,
} from "@/lib/geo/types";
import type { ShareCard } from "@/lib/share/cards";
import {
  level1Progress,
  milestoneOf,
  newlyCompleted,
  type Level1Progress,
} from "@/lib/travel/progress";
import type { RegionSelection } from "@/lib/travel/types";
import { useTravel } from "@/lib/travel/use-travel";
import { requestPersistence } from "@/lib/travel/persist";
import { BackupSection } from "./backup-section";
import { DestinationDraw } from "./draw/destination-draw";
import { Level1Celebration } from "./level1-celebration";
import { RegionPanel } from "./region-panel";
import { DESKTOP_QUERY, useIsDesktop } from "./responsive-dialog";
import { TravelMap, type AreaFill, type TravelMapHandle } from "./travel-map";
import { ShareDialog } from "./share-dialog";
import { TravelStats } from "./travel-stats";
import { TripCalendarDialog } from "./trip-calendar-dialog";
import { UploadDialog } from "./upload-dialog";

/** BottomSheet height="capped" 의 높이 (62dvh) */
const SHEET_HEIGHT_RATIO = 0.62;

export function MapApp() {
  const [map, setMap] = useState<CountryMap | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  /** 다음 여행지 뽑기 연출 중 */
  const [drawing, setDrawing] = useState(false);
  const mapRef = useRef<TravelMapHandle>(null);
  const travel = useTravel();
  const [shareCard, setShareCard] = useState<ShareCard | null>(null);
  // 공유 링크의 "나도 뽑아보기"(/?draw=1)로 들어오면 뽑기 설정을 바로 연다.
  // 뽑기는 지도·기록을 불러온 뒤 브라우저에서만 그려지므로 서버 렌더링과 어긋나지 않는다.
  const [startDraw] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("draw") === "1",
  );
  useEffect(() => {
    // 새로고침할 때 다시 열리지 않도록 주소에서 뺀다.
    if (startDraw)
      window.history.replaceState(null, "", window.location.pathname);
  }, [startDraw]);
  const [calendarFor, setCalendarFor] = useState<RegionShape | null>(null);
  const [drawRequest, setDrawRequest] = useState<{ level1: Level1Area } | null>(
    null,
  );

  useEffect(() => {
    loadCountryMap(DEFAULT_COUNTRY)
      .then(setMap)
      .catch((e: unknown) =>
        setMapError(
          e instanceof Error ? e.message : "지도를 불러오지 못했습니다",
        ),
      );
  }, []);

  const { selectionByRegion, photosByRegion, imageUrl, photoSize, photos } =
    travel;

  const fills = useMemo(() => {
    const result = new Map<string, AreaFill>();
    if (!map) return result;
    const toFill = (s: RegionSelection, withCrop: boolean): AreaFill | null => {
      const url = imageUrl(s.photoId, "thumbnail");
      if (!url) return null;
      const [width, height] = photoSize(s.photoId);
      return { url, width, height, crop: withCrop ? s.crop : undefined };
    };
    for (const r of map.regions) {
      const s = selectionByRegion.get(r.id);
      const fill = s && toFill(s, true);
      if (fill) result.set(r.id, fill);
    }
    // 그룹: 직접 지정한 대표 사진, 없으면 가장 최근에 지정한 구성 지역의 사진.
    // 구성 지역의 위치 조정 값은 그 지역 모양 기준이므로 그룹에는 쓰지 않는다.
    for (const g of map.groups) {
      const own = selectionByRegion.get(g.id);
      const latest = g.memberIds
        .map((id) => selectionByRegion.get(id))
        .filter((s): s is RegionSelection => !!s)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      const fill = own
        ? toFill(own, true)
        : latest
          ? toFill(latest, false)
          : null;
      if (fill) result.set(g.id, fill);
    }
    return result;
  }, [map, selectionByRegion, imageUrl, photoSize]);

  const selectionRegionIds = useMemo(
    () => new Set(selectionByRegion.keys()),
    [selectionByRegion],
  );
  const showToast = useToast();

  /** 방문 통계는 시/군/구 단위로만 센다 (그룹 대표 사진은 제외) */
  const visitedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const r of map?.regions ?? [])
      if (selectionByRegion.has(r.id)) ids.add(r.id);
    return ids;
  }, [map, selectionByRegion]);

  /** 시/도별 진행. 지도와 저장된 기록을 모두 불러오기 전에는 null */
  const progress = useMemo(
    () =>
      map && travel.ready ? level1Progress(map.regions, visitedIds) : null,
    [map, travel.ready, visitedIds],
  );
  const level1ById = useMemo(
    () => new Map((map?.level1 ?? []).map((a) => [a.id, a])),
    [map],
  );
  const shareLevel1 = useCallback(
    (p: Level1Progress) => {
      const area = level1ById.get(p.id);
      if (area)
        setShareCard({
          kind: "level1",
          level1: area,
          visited: p.visited,
          total: p.total,
        });
    },
    [level1ById],
  );
  const shareMap = useCallback(
    () =>
      setShareCard({
        kind: "map",
        completedLevel1: progress?.filter((p) => p.completed).length ?? 0,
      }),
    [progress],
  );

  // 사진을 채워 시/도를 새로 완성하면 축하한다. 처음 불러올 때는 축하하지 않는다.
  const [celebrating, setCelebrating] = useState<Level1Progress | null>(null);
  const [seenProgress, setSeenProgress] = useState(progress);
  if (progress !== seenProgress) {
    setSeenProgress(progress);
    // 백업 복원은 새로 해낸 게 아니므로 축하하지 않는다.
    if (seenProgress && progress && !travel.isRestored) {
      const done = newlyCompleted(seenProgress, progress);
      if (done.length > 0) setCelebrating(done[0]);
    }
  }

  // 방문 수가 기념 단계(10곳, 30곳 …)를 넘으면 알리고 지도 공유를 권한다.
  const lastVisited = useRef<number | null>(null);
  useEffect(() => {
    if (!progress || !map) return;
    const count = visitedIds.size;
    const before = lastVisited.current;
    lastVisited.current = count;
    if (before === null || count <= before || travel.isRestored) return;
    const { reached } = milestoneOf(count, map.regions.length);
    if (reached === null || reached <= before) return;
    showToast({
      body: `가본 곳 ${reached}곳을 채웠어요!`,
      endContent: (
        <Button
          label="지도 공유"
          size="sm"
          icon={<Icon icon={Share2} />}
          onClick={shareMap}
        />
      ),
    });
  }, [progress, map, visitedIds, showToast, shareMap, travel.isRestored]);

  const selected = useMemo<MapArea | null>(
    () =>
      map?.regions.find((r) => r.id === selectedId) ??
      map?.groups.find((g) => g.id === selectedId) ??
      null,
    [map, selectedId],
  );

  const selectedPhotos = useMemo(() => {
    if (!selected) return [];
    if (selected.kind === "region")
      return photosByRegion.get(selected.id) ?? [];
    return selected.memberIds
      .flatMap((id) => photosByRegion.get(id) ?? [])
      .sort((a, b) =>
        (b.takenAt ?? b.createdAt).localeCompare(a.takenAt ?? a.createdAt),
      );
  }, [selected, photosByRegion]);

  const challenge = useMemo(
    () =>
      travel.profile.challenge
        ? (map?.regions.find(
            (r) => r.id === travel.profile.challenge!.regionId,
          ) ?? null)
        : null,
    [map, travel.profile.challenge],
  );
  /** 뽑은 여행지에 대표 사진을 채우면 도전 완료 */
  const challengeDone = challenge !== null && visitedIds.has(challenge.id);

  const handleSelect = useCallback((area: MapArea | null) => {
    setSelectedId(area?.id ?? null);
    if (!area) return;
    // 모바일에서는 바텀시트가 화면 아래를 덮으므로, 남는 위쪽 영역의 가운데로 옮긴다.
    const sheetOpen = !window.matchMedia(DESKTOP_QUERY).matches;
    mapRef.current?.focusArea(area, {
      insets: sheetOpen
        ? { bottom: window.innerHeight * SHEET_HEIGHT_RATIO }
        : undefined,
    });
  }, []);

  const isDesktop = useIsDesktop();

  if (mapError) {
    return (
      <Center height="100dvh" padding={6}>
        <EmptyState
          icon={<Icon icon={MapPinOff} size="lg" />}
          title="지도를 불러오지 못했어요"
          description={mapError}
          actions={
            <Button
              label="다시 시도"
              variant="primary"
              onClick={() => location.reload()}
            />
          }
        />
      </Center>
    );
  }

  const ready = map !== null && travel.ready;

  const panel = selected && (
    <RegionPanel
      key={selected.id}
      area={selected}
      photos={selectedPhotos}
      isChallenge={!challengeDone && challenge?.id === selected.id}
      visitedMembers={
        selected.kind === "group"
          ? selected.memberIds.filter((id) => visitedIds.has(id)).length
          : undefined
      }
      selection={selectionByRegion.get(selected.id)}
      travel={travel}
      onApply={(photoId, crop) =>
        travel.setRepresentative(selected.id, photoId, crop)
      }
      onClear={() => travel.clearRepresentative(selected.id)}
      onUpload={() => setUploadOpen(true)}
      onClose={() => setSelectedId(null)}
      onAddToCalendar={
        challenge && challenge.id === selected.id
          ? () => setCalendarFor(challenge)
          : undefined
      }
    />
  );

  return (
    <AppShell
      mobileNav={false}
      topNav={
        <TopNav
          heading={
            <TopNavHeading
              heading="mapic"
              subheading={
                isDesktop
                  ? "내가 여행한 지역을 내 사진으로 채워가는 지도"
                  : undefined
              }
            />
          }
          endContent={
            <HStack gap={3} vAlign="center">
              {map && progress && (
                <TravelStats
                  totalRegions={map.regions.length}
                  visitedCount={visitedIds.size}
                  photoCount={photos.length}
                  progress={progress}
                  isCompact={!isDesktop}
                  onFocusLevel1={(id) => {
                    const area = level1ById.get(id);
                    if (area)
                      mapRef.current?.focusBounds(area.bounds, { maxScale: 6 });
                  }}
                  onShareMap={shareMap}
                  onShareLevel1={shareLevel1}
                  onDrawLevel1={(p) => {
                    const area = level1ById.get(p.id);
                    if (area) setDrawRequest({ level1: area });
                  }}
                  footer={<BackupSection travel={travel} />}
                />
              )}
              {isDesktop && (
                <Button
                  label="사진 등록"
                  variant="primary"
                  size="sm"
                  icon={<Icon icon={ImagePlus} />}
                  onClick={() => setUploadOpen(true)}
                />
              )}
            </HStack>
          }
        />
      }
    >
      <Layout
        content={
          <MapStage>
            {ready ? (
              <TravelMap
                ref={mapRef}
                map={map}
                fills={fills}
                selectedId={selectedId}
                challengeId={challengeDone ? null : challenge?.id}
                isControlsHidden={drawing}
                onSelect={handleSelect}
              />
            ) : (
              <Center height="100%">
                <Spinner size="lg" aria-label="지도 불러오는 중" />
              </Center>
            )}

            {ready &&
              !selected &&
              !drawing &&
              visitedIds.size === 0 &&
              !challenge && (
                <MapOverlay placement="top">
                  <Card padding={2} elevation="low">
                    <Text>지역을 눌러 대표 사진으로 채워보세요</Text>
                  </Card>
                </MapOverlay>
              )}
            {challenge && !challengeDone && !selected && !drawing && (
              <MapOverlay placement="top">
                <Button
                  label={`도전 중 · ${challenge.parentName ?? ""} ${challenge.name}`}
                  elevation="med"
                  icon={<Icon icon={Flag} />}
                  onClick={() => handleSelect(challenge)}
                />
              </MapOverlay>
            )}
            {challenge && challengeDone && (
              <MapOverlay placement="top">
                <Banner
                  status="success"
                  elevation="high"
                  icon={<Icon icon={PartyPopper} />}
                  title="도전 완료!"
                  description={`${challenge.name}을(를) 사진으로 채웠어요.`}
                  endContent={
                    <Button
                      label="확인"
                      size="sm"
                      onClick={() =>
                        void travel.updateProfile({ challenge: null })
                      }
                    />
                  }
                />
              </MapOverlay>
            )}

            {ready && (
              <DestinationDraw
                map={map}
                mapRef={mapRef}
                visitedIds={visitedIds}
                fills={fills}
                profile={travel.profile}
                onUpdateProfile={travel.updateProfile}
                onActiveChange={(active) => {
                  setDrawing(active);
                  if (active) setSelectedId(null);
                }}
                level1Request={drawRequest}
                isInitiallyOpen={startDraw}
                onAccepted={(target) =>
                  showToast({
                    body: `${target.name}, 다녀와서 사진으로 채워 주세요!`,
                    endContent: (
                      <Button
                        label="캘린더에 추가"
                        size="sm"
                        icon={<Icon icon={CalendarPlus} />}
                        onClick={() => setCalendarFor(target)}
                      />
                    ),
                  })
                }
              />
            )}
            {!drawing && !isDesktop && (
              <MapOverlay placement="bottom-start">
                <IconButton
                  label="사진 등록"
                  variant="primary"
                  size="lg"
                  elevation="high"
                  icon={<Icon icon={ImagePlus} />}
                  onClick={() => setUploadOpen(true)}
                />
              </MapOverlay>
            )}
          </MapStage>
        }
        end={
          isDesktop && panel ? (
            <LayoutPanel
              width={380}
              hasDivider
              padding={0}
              isScrollable={false}
              label={`${selected?.name ?? ""} 사진`}
            >
              {panel}
            </LayoutPanel>
          ) : undefined
        }
      />

      {!isDesktop && (
        <BottomSheet
          isOpen={panel !== null && panel !== undefined}
          onOpenChange={(open) => !open && setSelectedId(null)}
          label={`${selected?.name ?? ""} 사진`}
          hasScrim={false}
          height="capped"
          padding={0}
        >
          {panel}
        </BottomSheet>
      )}

      {map && (
        <UploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          regions={map.regions}
          defaultRegionId={selected?.kind === "region" ? selected.id : null}
          filledRegionIds={selectionRegionIds}
          onSubmit={async (items, { fillEmptyRegions }) => {
            const added = await travel.addPhotos(items);
            // 사진이 생겼으니 브라우저에 저장소를 지우지 말아 달라고 요청한다.
            void requestPersistence();
            const filled = fillEmptyRegions
              ? await travel.fillEmptyRegions(added)
              : 0;
            showToast({
              body:
                filled > 0
                  ? `사진 ${added.length}장을 등록하고 새로 ${filled}곳을 채웠어요`
                  : `사진 ${added.length}장을 등록했어요`,
            });
          }}
        />
      )}
      {map && shareCard && (
        <ShareDialog
          open
          onOpenChange={(open) => !open && setShareCard(null)}
          map={map}
          fills={fills}
          visitedCount={visitedIds.size}
          card={shareCard}
        />
      )}
      <Level1Celebration
        progress={celebrating}
        onClose={() => setCelebrating(null)}
        onShare={(p) => {
          setCelebrating(null);
          shareLevel1(p);
        }}
      />
      {calendarFor && (
        <TripCalendarDialog
          open
          onOpenChange={(open) => !open && setCalendarFor(null)}
          region={calendarFor}
        />
      )}
    </AppShell>
  );
}

/** 지도 영역. 지도 위에 떠 있는 안내·버튼의 기준이 된다. */
function MapStage({ children }: { children: React.ReactNode }) {
  return <div className="relative h-full min-h-0 bg-body">{children}</div>;
}

/** 지도 위에 띄우는 요소의 자리 (Astryx 에 지도 오버레이 배치 컴포넌트가 없어 직접 둔다) */
function MapOverlay({
  placement,
  children,
}: {
  placement: "top" | "bottom" | "bottom-start";
  children: React.ReactNode;
}) {
  const position = {
    top: "inset-x-3 top-3 justify-center",
    bottom: "inset-x-3 bottom-5 justify-center",
    "bottom-start": "bottom-3 left-3",
  }[placement];
  return (
    <div
      className={`pointer-events-none absolute z-10 flex ${position} [&>*]:pointer-events-auto`}
    >
      {children}
    </div>
  );
}
