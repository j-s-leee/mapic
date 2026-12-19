/**
 * 여행 일정을 캘린더에 넣는다. 서버 없이 기기에서 캘린더 파일(.ics)을 만들거나
 * Google 캘린더의 일정 추가 화면 주소를 만든다.
 */

export interface TripEvent {
  title: string;
  description: string;
  /** 출발일 (YYYY-MM-DD) */
  start: string;
  /** 0 = 당일치기, 1 = 1박 2일 … */
  nights: number;
  /** 같은 일정을 다시 넣으면 캘린더가 새로 만들지 않고 바꾸도록 고정 ID */
  uid: string;
}

/** YYYY-MM-DD → YYYYMMDD */
const compact = (date: string) => date.replaceAll("-", "");

/** 종일 일정의 끝 날짜는 마지막 날 다음날이다 (RFC 5545). */
export function endDateExclusive(start: string, nights: number) {
  const [y, m, d] = start.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1, d + nights + 1));
  return end.toISOString().slice(0, 10);
}

/** RFC 5545 TEXT 값 이스케이프 */
function escapeText(text: string) {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** 한 줄은 75바이트를 넘기지 않는다 (RFC 5545 3.1). 한글이 잘리지 않게 글자 단위로 접는다. */
function fold(line: string) {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // 이어지는 줄은 앞의 공백 1바이트를 뺀다
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

function stamp(now: Date) {
  return now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

export function buildIcs(event: TripEvent, now = new Date()) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//mapic//trip//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART;VALUE=DATE:${compact(event.start)}`,
    `DTEND;VALUE=DATE:${compact(endDateExclusive(event.start, event.nights))}`,
    `SUMMARY:${escapeText(event.title)}`,
    `DESCRIPTION:${escapeText(event.description)}`,
    "TRANSP:TRANSPARENT",
    // 전날 오전 9시에 알림 (종일 일정 기준 -15시간)
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText(event.title)}`,
    "TRIGGER:-PT15H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Google 캘린더 일정 추가 화면 (로그인한 사용자가 직접 저장한다) */
export function googleCalendarUrl(event: TripEvent) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    details: event.description,
    dates: `${compact(event.start)}/${compact(endDateExclusive(event.start, event.nights))}`,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
