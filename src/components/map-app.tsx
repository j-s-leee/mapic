"use client";

import { Flag, ImagePlus, Loader2, PartyPopper } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_COUNTRY } from "@/lib/geo/countries";
import { loadCountryMap } from "@/lib/geo/load";
import type { CountryMap, MapArea } from "@/lib/geo/types";
import type { RegionSelection } from "@/lib/travel/types";
import { useTravel } from "@/lib/travel/use-travel";
import { DestinationDraw } from "./draw/destination-draw";
import { RegionPanel } from "./region-panel";
import { TravelMap, type AreaFill, type TravelMapHandle } from "./travel-map";
import { TravelStats } from "./travel-stats";
import { Button } from "./ui/button";
import { UploadDialog } from "./upload-dialog";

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
    if (area) mapRef.current?.focusArea(area);
  }, []);

  if (mapError) {
    return (
      <div className="grid flex-1 place-items-center p-8 text-sm text-destructive">
        {mapError}
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="z-20 flex items-center gap-3 border-b border-border bg-background/95 px-4 py-2.5 backdrop-blur">
        <div className="mr-auto">
          <h1 className="text-lg font-bold tracking-tight">
            mapic<span className="text-primary">.</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            내가 여행한 지역을 내 사진으로 채워가는 지도
          </p>
        </div>
        {map && (
          <TravelStats
            regions={map.regions}
            level1={map.level1}
            visitedIds={visitedIds}
            onFocusLevel1={(area) =>
              mapRef.current?.focusBounds(area.bounds, 6)
            }
            photoCount={photos.length}
          />
        )}
        <Button
          size="sm"
          className="hidden sm:inline-flex"
          onClick={() => setUploadOpen(true)}
        >
          <ImagePlus /> 사진 등록
        </Button>
      </header>

      <main className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="map-surface relative min-h-0 flex-1">
          {map && travel.ready ? (
            <TravelMap
              ref={mapRef}
              map={map}
              fills={fills}
              selectedId={selectedId}
              challengeId={challengeDone ? null : challenge?.id}
              onSelect={handleSelect}
            />
          ) : (
            <div className="grid h-full place-items-center text-muted-foreground">
              <Loader2 className="size-6 animate-spin" />
            </div>
          )}
          {map &&
            travel.ready &&
            !selected &&
            !drawing &&
            visitedIds.size === 0 &&
            !challenge && (
              <p className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-background/90 px-4 py-2 text-sm shadow ring-1 ring-border">
                지역을 눌러 대표 사진으로 채워보세요
              </p>
            )}
          {challenge && !challengeDone && !selected && !drawing && (
            <button
              type="button"
              onClick={() => handleSelect(challenge)}
              className="absolute inset-x-0 top-3 mx-auto flex w-fit items-center gap-1.5 rounded-full bg-background/90 px-4 py-2 text-sm shadow ring-1 ring-border hover:bg-background"
            >
              <Flag className="size-4 text-primary" />
              도전 중 · {challenge.parentName} {challenge.name}
            </button>
          )}
          {challenge && challengeDone && (
            <div className="absolute inset-x-3 top-3 z-10 mx-auto flex max-w-sm items-center gap-3 rounded-2xl bg-background px-4 py-3 shadow-lg ring-1 ring-border">
              <PartyPopper className="size-6 shrink-0 text-primary" />
              <p className="flex-1 text-sm">
                <b>도전 완료!</b> {challenge.name}을(를) 사진으로 채웠어요.
              </p>
              <Button
                size="sm"
                onClick={() => void travel.updateProfile({ challenge: null })}
              >
                확인
              </Button>
            </div>
          )}
          {map && travel.ready && (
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
          {!drawing && (
            <Button
              size="icon"
              className="absolute bottom-3 left-3 size-12 rounded-full shadow-lg sm:hidden"
              aria-label="사진 등록"
              onClick={() => setUploadOpen(true)}
            >
              <ImagePlus className="size-5!" />
            </Button>
          )}
        </div>

        {selected && (
          <aside className="h-[55dvh] shrink-0 border-t border-border shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.2)] md:h-auto md:w-[380px] md:border-l md:border-t-0 md:shadow-none">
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
          </aside>
        )}
      </main>

      {map && (
        <UploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          regions={map.regions}
          defaultRegionId={selected?.kind === "region" ? selected.id : null}
          onSubmit={async (items) => {
            await travel.addPhotos(items);
          }}
        />
      )}
    </div>
  );
}
