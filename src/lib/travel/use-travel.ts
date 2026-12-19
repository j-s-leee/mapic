"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PhotoCrop } from "./crop";
import { pickAutoRepresentatives } from "./auto-fill";
import { LocalTravelRepository } from "./local-repository";
import {
  isSamplePhotoId,
  SAMPLE_HEIGHT,
  SAMPLE_WIDTH,
  sampleImageUrl,
} from "./samples";
import type {
  ImageVariant,
  NewPhoto,
  Photo,
  RegionSelection,
  TravelProfile,
  TravelRepository,
} from "./types";

let repository: TravelRepository | null = null;
function getRepository() {
  repository ??= new LocalTravelRepository();
  return repository;
}

type UrlMap = Record<string, string>;
const urlKey = (id: string, variant: ImageVariant) => `${id}/${variant}`;

function loadAll() {
  const repo = getRepository();
  return Promise.all([
    repo.listPhotos(),
    repo.listSelections(),
    repo.getProfile(),
  ]);
}

function resolveUrls(ids: string[], variant: ImageVariant) {
  const repo = getRepository();
  return Promise.all(
    ids.map(async (id) => {
      const url = isSamplePhotoId(id)
        ? sampleImageUrl(id)
        : await repo.getImageUrl(id, variant);
      return [urlKey(id, variant), url] as const;
    }),
  );
}

export function useTravel() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selections, setSelections] = useState<RegionSelection[]>([]);
  const [urls, setUrls] = useState<UrlMap>({});
  const [profile, setProfile] = useState<TravelProfile>({
    home: null,
    challenge: null,
  });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      loadAll().then(([p, s]) => {
        setPhotos(p);
        setSelections(s);
      }),
    [],
  );

  useEffect(() => {
    loadAll()
      .then(([p, s, prof]) => {
        setPhotos(p);
        setSelections(s);
        setProfile(prof);
      })
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "저장소를 열지 못했습니다"),
      )
      .finally(() => setReady(true));
  }, []);

  /** 필요한 이미지 URL 을 비동기로 확보한다. 샘플은 즉시 생성된다. */
  const ensureUrls = useCallback(
    (ids: string[], variant: ImageVariant) =>
      resolveUrls(
        ids.filter((id) => !urls[urlKey(id, variant)]),
        variant,
      ).then((entries) => {
        if (entries.length === 0) return;
        setUrls((prev) => {
          const next = { ...prev };
          for (const [k, v] of entries) if (v) next[k] = v;
          return next;
        });
      }),
    [urls],
  );

  const imageUrl = useCallback(
    (id: string, variant: ImageVariant = "thumbnail") =>
      urls[urlKey(id, variant)] ?? null,
    [urls],
  );

  // 지도에 표시되는 대표 사진은 항상 준비해 둔다.
  useEffect(() => {
    void ensureUrls(
      selections.map((s) => s.photoId),
      "thumbnail",
    );
  }, [selections, ensureUrls]);

  const selectionByRegion = useMemo(() => {
    const map = new Map<string, RegionSelection>();
    for (const s of selections) map.set(s.regionId, s);
    return map;
  }, [selections]);

  const photosByRegion = useMemo(() => {
    const map = new Map<string, Photo[]>();
    for (const p of photos) {
      if (!p.regionId) continue;
      const list = map.get(p.regionId) ?? [];
      list.push(p);
      map.set(p.regionId, list);
    }
    for (const list of map.values())
      list.sort((a, b) =>
        (b.takenAt ?? b.createdAt).localeCompare(a.takenAt ?? a.createdAt),
      );
    return map;
  }, [photos]);

  /** 사진 원본 비율 계산용 크기. 샘플은 고정 크기다. */
  const photoSize = useMemo(() => {
    const byId = new Map(photos.map((p) => [p.id, p]));
    return (id: string): [number, number] => {
      if (isSamplePhotoId(id)) return [SAMPLE_WIDTH, SAMPLE_HEIGHT];
      const p = byId.get(id);
      return p ? [p.width, p.height] : [1, 1];
    };
  }, [photos]);

  const setRepresentative = useCallback(
    async (regionId: string, photoId: string, crop?: PhotoCrop) => {
      const selection = await getRepository().setSelection(
        regionId,
        photoId,
        crop,
      );
      setSelections((prev) => [
        ...prev.filter((s) => s.regionId !== regionId),
        selection,
      ]);
    },
    [],
  );

  const clearRepresentative = useCallback(async (regionId: string) => {
    await getRepository().clearSelection(regionId);
    setSelections((prev) => prev.filter((s) => s.regionId !== regionId));
  }, []);

  const addPhotos = useCallback(async (items: NewPhoto[]) => {
    const added = await getRepository().addPhotos(items);
    setPhotos((prev) => [...prev, ...added]);
    return added;
  }, []);

  /**
   * 대표 사진이 없는 지역을 주어진 사진으로 채운다.
   * @returns 새로 채운 지역 수
   */
  const fillEmptyRegions = useCallback(
    async (candidates: Photo[]) => {
      const picks = pickAutoRepresentatives(
        candidates,
        new Set(selections.map((s) => s.regionId)),
      );
      if (picks.size === 0) return 0;
      const added = await getRepository().setSelections(
        [...picks].map(([regionId, photoId]) => ({ regionId, photoId })),
      );
      const ids = new Set(added.map((s) => s.regionId));
      setSelections((prev) => [...prev.filter((s) => !ids.has(s.regionId)), ...added]);
      return added.length;
    },
    [selections],
  );

  const deletePhoto = useCallback(
    async (photoId: string) => {
      await getRepository().deletePhoto(photoId);
      await reload();
    },
    [reload],
  );

  const movePhoto = useCallback(
    async (photoId: string, regionId: string) => {
      await getRepository().updatePhotoRegion(photoId, regionId);
      await reload();
    },
    [reload],
  );

  const updateProfile = useCallback(async (patch: Partial<TravelProfile>) => {
    setProfile(await getRepository().updateProfile(patch));
  }, []);

  return {
    ready,
    error,
    profile,
    updateProfile,
    photos,
    selections,
    selectionByRegion,
    photosByRegion,
    photoSize,
    imageUrl,
    ensureUrls,
    setRepresentative,
    clearRepresentative,
    addPhotos,
    fillEmptyRegions,
    deletePhoto,
    movePhoto,
  };
}

export type TravelState = ReturnType<typeof useTravel>;
