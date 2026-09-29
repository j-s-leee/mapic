import exifr from "exifr";

export interface ProcessedPhoto {
  original: Blob;
  thumbnail: Blob;
  width: number;
  height: number;
  latitude: number | null;
  longitude: number | null;
  takenAt: string | null;
  camera: string | null;
}

/** 원본은 긴 변 기준 2048px, 지도용 썸네일은 640px 로 변환한다. */
const ORIGINAL_MAX = 2048;
const THUMBNAIL_MAX = 640;

interface ExifData {
  latitude?: number;
  longitude?: number;
  DateTimeOriginal?: Date;
  CreateDate?: Date;
  Make?: string;
  Model?: string;
}

export async function readExif(file: File) {
  try {
    const data = (await exifr.parse(file, {
      gps: true,
      pick: [
        "latitude",
        "longitude",
        "GPSLatitude",
        "GPSLongitude",
        "GPSLatitudeRef",
        "GPSLongitudeRef",
        "DateTimeOriginal",
        "CreateDate",
        "Make",
        "Model",
      ],
    })) as ExifData | undefined;
    if (!data) return { latitude: null, longitude: null, takenAt: null, camera: null };
    const valid = (n: unknown): n is number =>
      typeof n === "number" && Number.isFinite(n);
    const taken = data.DateTimeOriginal ?? data.CreateDate;
    const camera = [data.Make, data.Model]
      .filter(Boolean)
      .join(" ")
      .trim();
    return {
      latitude: valid(data.latitude) ? data.latitude : null,
      longitude: valid(data.longitude) ? data.longitude : null,
      takenAt:
        taken instanceof Date && !Number.isNaN(taken.getTime())
          ? taken.toISOString()
          : null,
      camera: camera || null,
    };
  } catch {
    return { latitude: null, longitude: null, takenAt: null, camera: null };
  }
}

async function resize(bitmap: ImageBitmap, max: number, quality: number) {
  const ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * ratio);
  const h = Math.round(bitmap.height * ratio);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("캔버스를 사용할 수 없습니다");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality),
  );
  if (!blob) throw new Error("이미지를 변환하지 못했습니다");
  return { blob, width: w, height: h };
}

/**
 * 업로드 전 브라우저에서 EXIF 를 읽고 이미지를 WebP 로 변환한다.
 * 서버 업로드(Phase 2)에서는 같은 역할을 Sharp 가 담당한다.
 */
export async function processPhoto(file: File): Promise<ProcessedPhoto> {
  const exif = await readExif(file);
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const original = await resize(bitmap, ORIGINAL_MAX, 0.86);
    const thumbnail = await resize(bitmap, THUMBNAIL_MAX, 0.8);
    return {
      original: original.blob,
      thumbnail: thumbnail.blob,
      width: original.width,
      height: original.height,
      ...exif,
    };
  } finally {
    bitmap.close();
  }
}
