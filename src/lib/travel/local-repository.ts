import { createStore, del, get, set, type UseStore } from "idb-keyval";
import { uuid } from "../uuid";
import type { PhotoCrop } from "./crop";
import type {
  ImageVariant,
  NewPhoto,
  Photo,
  RegionSelection,
  TravelProfile,
  TravelRepository,
} from "./types";

const PHOTOS_KEY = "photos";
const SELECTIONS_KEY = "selections";
const PROFILE_KEY = "profile";
const EMPTY_PROFILE: TravelProfile = { home: null, challenge: null };

const blobKey = (photoId: string, variant: ImageVariant) =>
  `${photoId}/${variant}`;

/** 예전에 저장된 좌표 칸을 뺀다 */
function withoutCoordinates(photo: Photo): Photo {
  const rest = { ...photo } as Photo & {
    latitude?: unknown;
    longitude?: unknown;
  };
  delete rest.latitude;
  delete rest.longitude;
  return rest;
}

/**
 * IndexedDB 기반 저장소 (Phase 1).
 * 새로고침해도 대표 사진과 업로드한 사진이 유지된다.
 */
export class LocalTravelRepository implements TravelRepository {
  private meta: UseStore;
  private blobs: UseStore;
  private urls = new Map<string, string>();

  constructor() {
    this.meta = createStore("mapic-meta", "kv");
    this.blobs = createStore("mapic-blobs", "kv");
  }

  async listPhotos(): Promise<Photo[]> {
    const photos = (await get<Photo[]>(PHOTOS_KEY, this.meta)) ?? [];
    // 예전 버전은 촬영 위치 좌표를 저장했다. 읽을 때 지우고 다시 쓴다.
    if (photos.some((p) => "latitude" in p || "longitude" in p)) {
      const cleaned = photos.map(withoutCoordinates);
      await set(PHOTOS_KEY, cleaned, this.meta);
      return cleaned;
    }
    return photos;
  }

  async addPhoto(item: NewPhoto): Promise<Photo> {
    const [photo] = await this.addPhotos([item]);
    return photo;
  }

  async addPhotos(items: NewPhoto[]): Promise<Photo[]> {
    const createdAt = new Date().toISOString();
    const added: Photo[] = [];
    for (const { original, thumbnail, meta } of items) {
      const photo: Photo = withoutCoordinates({
        ...meta,
        id: uuid(),
        createdAt,
      });
      await set(blobKey(photo.id, "original"), original, this.blobs);
      await set(blobKey(photo.id, "thumbnail"), thumbnail, this.blobs);
      added.push(photo);
    }
    // 목록은 한 번만 다시 쓴다 (장마다 쓰면 사진 수의 제곱만큼 쓰게 된다).
    const photos = await this.listPhotos();
    await set(PHOTOS_KEY, [...photos, ...added], this.meta);
    return added;
  }

  async updatePhotoRegion(photoId: string, regionId: string) {
    const photos = await this.listPhotos();
    const before = photos.find((p) => p.id === photoId);
    await set(
      PHOTOS_KEY,
      photos.map((p) =>
        p.id === photoId
          ? { ...p, regionId, regionSource: "manual" as const }
          : p,
      ),
      this.meta,
    );
    if (before?.regionId && before.regionId !== regionId) {
      await this.dropSelectionsOf(photoId);
    }
  }

  async deletePhoto(photoId: string) {
    const photos = await this.listPhotos();
    await set(
      PHOTOS_KEY,
      photos.filter((p) => p.id !== photoId),
      this.meta,
    );
    await this.dropSelectionsOf(photoId);
    for (const variant of ["original", "thumbnail"] as const) {
      const key = blobKey(photoId, variant);
      await del(key, this.blobs);
      const url = this.urls.get(key);
      if (url) {
        URL.revokeObjectURL(url);
        this.urls.delete(key);
      }
    }
  }

  async getImageUrl(photoId: string, variant: ImageVariant) {
    const key = blobKey(photoId, variant);
    const cached = this.urls.get(key);
    if (cached) return cached;
    const blob = await get<Blob>(key, this.blobs);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.urls.set(key, url);
    return url;
  }

  async listSelections(): Promise<RegionSelection[]> {
    return (await get<RegionSelection[]>(SELECTIONS_KEY, this.meta)) ?? [];
  }

  async setSelection(regionId: string, photoId: string, crop?: PhotoCrop) {
    const selection: RegionSelection = {
      regionId,
      photoId,
      ...(crop ? { crop } : {}),
      updatedAt: new Date().toISOString(),
    };
    const rest = (await this.listSelections()).filter(
      (s) => s.regionId !== regionId,
    );
    await set(SELECTIONS_KEY, [...rest, selection], this.meta);
    return selection;
  }

  async setSelections(entries: { regionId: string; photoId: string }[]) {
    const updatedAt = new Date().toISOString();
    const next = entries.map<RegionSelection>((e) => ({ ...e, updatedAt }));
    const ids = new Set(next.map((s) => s.regionId));
    const rest = (await this.listSelections()).filter(
      (s) => !ids.has(s.regionId),
    );
    await set(SELECTIONS_KEY, [...rest, ...next], this.meta);
    return next;
  }

  async clearSelection(regionId: string) {
    const rest = (await this.listSelections()).filter(
      (s) => s.regionId !== regionId,
    );
    await set(SELECTIONS_KEY, rest, this.meta);
  }

  async getProfile(): Promise<TravelProfile> {
    return {
      ...EMPTY_PROFILE,
      ...(await get<TravelProfile>(PROFILE_KEY, this.meta)),
    };
  }

  async updateProfile(patch: Partial<TravelProfile>) {
    const profile = { ...(await this.getProfile()), ...patch };
    await set(PROFILE_KEY, profile, this.meta);
    return profile;
  }

  async getImage(photoId: string, variant: ImageVariant) {
    return (await get<Blob>(blobKey(photoId, variant), this.blobs)) ?? null;
  }

  async restore(
    items: { photo: Photo; original: Blob; thumbnail: Blob }[],
    selections: RegionSelection[],
  ) {
    for (const { photo, original, thumbnail } of items) {
      await set(blobKey(photo.id, "original"), original, this.blobs);
      await set(blobKey(photo.id, "thumbnail"), thumbnail, this.blobs);
    }
    const photos = await this.listPhotos();
    const have = new Set(photos.map((p) => p.id));
    await set(
      PHOTOS_KEY,
      [
        ...photos,
        ...items
          .map((i) => withoutCoordinates(i.photo))
          .filter((p) => !have.has(p.id)),
      ],
      this.meta,
    );
    const regions = new Set(selections.map((s) => s.regionId));
    const rest = (await this.listSelections()).filter(
      (s) => !regions.has(s.regionId),
    );
    await set(SELECTIONS_KEY, [...rest, ...selections], this.meta);
  }

  private async dropSelectionsOf(photoId: string) {
    const rest = (await this.listSelections()).filter(
      (s) => s.photoId !== photoId,
    );
    await set(SELECTIONS_KEY, rest, this.meta);
  }
}
