"use client";

import { ImagePlus, Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_COUNTRY } from "@/lib/geo/countries";
import { loadCountryMap } from "@/lib/geo/load";
import type { CountryMap, RegionShape } from "@/lib/geo/types";
import { useTravel } from "@/lib/travel/use-travel";
import { RegionPanel } from "./region-panel";
import { TravelMap, type TravelMapHandle } from "./travel-map";
import { TravelStats } from "./travel-stats";
import { Button } from "./ui/button";
import { UploadDialog } from "./upload-dialog";

export function MapApp() {
  const [map, setMap] = useState<CountryMap | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const mapRef = useRef<TravelMapHandle>(null);
  const travel = useTravel();

  useEffect(() => {
    loadCountryMap(DEFAULT_COUNTRY)
      .then(setMap)
      .catch((e: unknown) =>
        setMapError(e instanceof Error ? e.message : "지도를 불러오지 못했습니다"),
      );
  }, []);

  const { selectionByRegion, photosByRegion, imageUrl, photos } = travel;

  const fills = useMemo(() => {
    const result = new Map<string, string>();
    for (const [regionId, s] of selectionByRegion) {
      const url = imageUrl(s.photoId, "thumbnail");
      if (url) result.set(regionId, url);
    }
    return result;
  }, [selectionByRegion, imageUrl]);

  const visitedIds = useMemo(
    () => new Set(selectionByRegion.keys()),
    [selectionByRegion],
  );

  const selected = useMemo(
    () => map?.regions.find((r) => r.id === selectedId) ?? null,
    [map, selectedId],
  );

  const handleSelect = useCallback((region: RegionShape | null) => {
    setSelectedId(region?.id ?? null);
    if (region) mapRef.current?.focusRegion(region);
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
            visitedIds={visitedIds}
            photoCount={photos.length}
          />
        )}
        <Button size="sm" className="hidden sm:inline-flex" onClick={() => setUploadOpen(true)}>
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
              onSelect={handleSelect}
            />
          ) : (
            <div className="grid h-full place-items-center text-muted-foreground">
              <Loader2 className="size-6 animate-spin" />
            </div>
          )}
          {map && travel.ready && !selected && visitedIds.size === 0 && (
            <p className="pointer-events-none absolute inset-x-0 bottom-6 mx-auto w-fit rounded-full bg-background/90 px-4 py-2 text-sm shadow ring-1 ring-border">
              지역을 눌러 대표 사진으로 채워보세요
            </p>
          )}
          <Button
            size="icon"
            className="absolute bottom-3 left-3 size-12 rounded-full shadow-lg sm:hidden"
            aria-label="사진 등록"
            onClick={() => setUploadOpen(true)}
          >
            <ImagePlus className="size-5!" />
          </Button>
        </div>

        {selected && (
          <aside className="h-[55dvh] shrink-0 border-t border-border shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.2)] md:h-auto md:w-[380px] md:border-l md:border-t-0 md:shadow-none">
            <RegionPanel
              key={selected.id}
              region={selected}
              photos={photosByRegion.get(selected.id) ?? []}
              selection={selectionByRegion.get(selected.id)}
              travel={travel}
              onApply={(photoId) => travel.setRepresentative(selected.id, photoId)}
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
          defaultRegionId={selectedId}
          onSubmit={async (items) => {
            await travel.addPhotos(items);
          }}
        />
      )}
    </div>
  );
}
