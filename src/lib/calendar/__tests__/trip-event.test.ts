import { describe, expect, it } from "vitest";
import {
  buildIcs,
  endDateExclusive,
  googleCalendarUrl,
  type TripEvent,
} from "../trip-event";

const event: TripEvent = {
  title: "여행: 강원특별자치도 강릉시",
  description: "mapic 에서 뽑은 다음 여행지, 다녀와서 사진으로 채우기",
  start: "2026-12-31",
  nights: 1,
  uid: "KR-42150@mapic",
};

describe("endDateExclusive", () => {
  it("마지막 날의 다음날 (월·연도 넘김 포함)", () => {
    expect(endDateExclusive("2026-12-31", 0)).toBe("2027-01-01");
    expect(endDateExclusive("2026-02-28", 1)).toBe("2026-03-02");
  });
});

describe("buildIcs", () => {
  const ics = buildIcs(event, new Date("2026-12-20T03:04:05.678Z"));
  const lines = ics.split("\r\n");

  it("종일 일정과 알림을 담는다", () => {
    expect(lines).toContain("DTSTART;VALUE=DATE:20261231");
    expect(lines).toContain("DTEND;VALUE=DATE:20270102");
    expect(lines).toContain("DTSTAMP:20261220T030405Z");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("쉼표를 이스케이프하고 75바이트마다 줄을 접는다", () => {
    expect(ics).toContain("뽑은 다음 여행지\\,");
    const encoder = new TextEncoder();
    for (const line of lines)
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain(`SUMMARY:${event.title}`);
  });
});

describe("googleCalendarUrl", () => {
  it("날짜 범위를 넣는다", () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.searchParams.get("dates")).toBe("20261231/20270102");
    expect(url.searchParams.get("text")).toBe(event.title);
  });
});
