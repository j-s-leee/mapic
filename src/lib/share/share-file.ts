/**
 * 이미지 저장·공유.
 * 서버에 아무것도 올리지 않고 기기의 공유 시트(Web Share API)나 다운로드로 내보낸다.
 */

/** 이 브라우저에서 파일 공유 시트를 열 수 있는지. HTTPS(또는 localhost)에서만 가능하다. */
export function canShareFile(file: File): boolean {
  if (typeof navigator === "undefined") return false;
  if (typeof navigator.share !== "function") return false;
  if (typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/** 공유 시트를 연다. 사용자가 닫으면 "cancelled". */
export async function shareFile(
  file: File,
  data: { title?: string; text?: string },
): Promise<"shared" | "cancelled"> {
  try {
    await navigator.share({ files: [file], ...data });
    return "shared";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    throw e;
  }
}

/** 파일로 내려받는다. */
export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 일부 브라우저는 클릭 직후 바로 해제하면 다운로드가 취소된다.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
