/**
 * 브라우저 저장소 보존 요청.
 * 요청하지 않으면 브라우저가 저장 공간이 부족할 때, Safari 는 사이트를 한동안 쓰지 않았을 때
 * 이 사이트의 데이터(사진 포함)를 지울 수 있다. 홈 화면에 추가한 웹 앱은 대체로 보존된다.
 */

export type PersistState = "persisted" | "best-effort" | "unsupported";

export async function persistState(): Promise<PersistState> {
  if (typeof navigator === "undefined" || !navigator.storage?.persisted)
    return "unsupported";
  try {
    return (await navigator.storage.persisted()) ? "persisted" : "best-effort";
  } catch {
    return "unsupported";
  }
}

/** 보존을 요청한다. 브라우저가 사용 기록 등을 보고 허락하거나 조용히 거절한다. */
export async function requestPersistence(): Promise<PersistState> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist)
    return "unsupported";
  try {
    return (await navigator.storage.persist()) ? "persisted" : "best-effort";
  } catch {
    return "unsupported";
  }
}

/** 홈 화면에 추가한 앱으로 실행 중인지 */
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
