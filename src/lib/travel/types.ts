/**
 * DB 의 photos 테이블과 대응.
 * 촬영 위치 좌표는 지역 판정에만 쓰고 저장하지 않는다 (집·직장 위치가 드러날 수 있다).
 */
export interface Photo {
  id: string;
  regionId: string | null;
  /** ISO 8601 */
  takenAt: string | null;
  createdAt: string;
  width: number;
  height: number;
  /** 지역을 GPS 로 판정했는지, 사용자가 직접 지정했는지 */
  regionSource: "gps" | "manual";
  camera: string | null;
  fileName: string;
  /** 샘플 사진이면 true (저장소에 저장되지 않음) */
  sample?: boolean;
}

import type { DrawRangeId } from "@/lib/draw/draw";
import type { PhotoCrop } from "./crop";

/**
 * DB 의 region_selections 테이블과 대응.
 * regionId 는 시/군/구 ID 또는 그룹 ID(예: 서울특별시 KR-11, 수원시 KR-31010)이다.
 */
export interface RegionSelection {
  regionId: string;
  photoId: string;
  /** 지역 안에서 사진이 보이는 위치. 없으면 가운데 */
  crop?: PhotoCrop;
  updatedAt: string;
}

/**
 * 거주지. 당일치기·근교 뽑기의 기준이 된다.
 * 개인정보 보호를 위해 좌표는 저장하지 않고 시/군/구 ID 만 저장한다.
 */
export interface HomeRegion {
  regionId: string;
  /** 현재 위치로 찾았는지, 직접 골랐는지 */
  source: "gps" | "manual";
  updatedAt: string;
}

/** 뽑기로 정한 다음 여행지. 그 지역에 대표 사진을 지정하면 완료된다. */
export interface TravelChallenge {
  regionId: string;
  /** 근교 / 당일치기 / 전국 */
  range: DrawRangeId;
  drawnAt: string;
}

export interface TravelProfile {
  home: HomeRegion | null;
  challenge: TravelChallenge | null;
}

export type ImageVariant = "original" | "thumbnail";

export interface NewPhoto {
  original: Blob;
  thumbnail: Blob;
  meta: Omit<Photo, "id" | "createdAt">;
}

/**
 * 여행 기록 저장소.
 * Phase 1 은 브라우저(IndexedDB) 구현을 사용하고, 이후 Supabase + R2 구현으로 교체한다.
 */
export interface TravelRepository {
  listPhotos(): Promise<Photo[]>;
  addPhoto(photo: NewPhoto): Promise<Photo>;
  /** 여러 장을 한 번에 등록한다 (사진첩에서 한꺼번에 가져올 때) */
  addPhotos(photos: NewPhoto[]): Promise<Photo[]>;
  updatePhotoRegion(photoId: string, regionId: string): Promise<void>;
  deletePhoto(photoId: string): Promise<void>;
  /** 이미지 표시용 URL */
  getImageUrl(photoId: string, variant: ImageVariant): Promise<string | null>;
  listSelections(): Promise<RegionSelection[]>;
  setSelection(
    regionId: string,
    photoId: string,
    crop?: PhotoCrop,
  ): Promise<RegionSelection>;
  clearSelection(regionId: string): Promise<void>;
  /** 여러 지역의 대표 사진을 한 번에 지정한다 (위치 조정 없음) */
  setSelections(
    entries: { regionId: string; photoId: string }[],
  ): Promise<RegionSelection[]>;
  getProfile(): Promise<TravelProfile>;
  updateProfile(patch: Partial<TravelProfile>): Promise<TravelProfile>;
  /** 이미지 파일 (백업용) */
  getImage(photoId: string, variant: ImageVariant): Promise<Blob | null>;
  /**
   * 백업에서 사진을 ID·등록 시각 그대로 되살린다.
   * 대표 사진도 위치 조정·지정 시각 그대로 넣는다 (같은 지역은 덮어쓴다).
   */
  restore(
    photos: { photo: Photo; original: Blob; thumbnail: Blob }[],
    selections: RegionSelection[],
  ): Promise<void>;
}
