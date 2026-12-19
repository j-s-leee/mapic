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
import { Flag, ImagePlus, MapPinOff, PartyPopper } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_COUNTRY } from "@/lib/geo/countries";
import { loadCountryMap } from "@/lib/geo/load";
import type { CountryMap, MapArea } from "@/lib/geo/types";
import type { RegionSelection } from "@/lib/travel/types";
import { useTravel } from "@/lib/travel/use-travel";
import { DestinationDraw } from "./draw/destination-draw";
import { RegionPanel } from "./region-panel";
import { DESKTOP_QUERY, useIsDesktop } from "./responsive-dialog";
import { TravelMap, type AreaFill, type TravelMapHandle } from "./travel-map";
import { TravelStats } from "./travel-stats";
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
                isDesktop ? "내가 여행한 지역을 내 사진으로 채워가는 지도" : undefined
              }
            />
          }
          endContent={
            <HStack gap={3} vAlign="center">
              {map && (
                <TravelStats
                  regions={map.regions}
                  level1={map.level1}
                  visitedIds={visitedIds}
                  photoCount={photos.length}
                  isCompact={!isDesktop}
                  onFocusLevel1={(area) =>
                    mapRef.current?.focusBounds(area.bounds, { maxScale: 6 })
                  }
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
