/** 뽑기 결과 링크 (/d/{지역 ID}). 거주지·거리 같은 개인 정보는 넣지 않는다. */
export function drawLinkPath(regionId: string) {
  return `/d/${encodeURIComponent(regionId)}`;
}

/** 링크로 들어온 사람이 누르는 "나도 뽑아보기": 첫 화면에서 뽑기 설정을 바로 연다. */
export const START_DRAW_PATH = "/?draw=1";

export function drawLinkTitle(place: string) {
  return `다음 여행지는 ${place}!`;
}
