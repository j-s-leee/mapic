/** DB 의 photos 테이블과 대응 */
export interface Photo {
  id: string;
  regionId: string | null;
  latitude: number | null;
  longitude: number | null;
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

/** DB 의 region_selections 테이블과 대응 */
export interface RegionSelection {
  regionId: string;
  photoId: string;
  updatedAt: string;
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
  updatePhotoRegion(photoId: string, regionId: string): Promise<void>;
  deletePhoto(photoId: string): Promise<void>;
  /** 이미지 표시용 URL */
  getImageUrl(photoId: string, variant: ImageVariant): Promise<string | null>;
  listSelections(): Promise<RegionSelection[]>;
  setSelection(regionId: string, photoId: string): Promise<RegionSelection>;
  clearSelection(regionId: string): Promise<void>;
}
