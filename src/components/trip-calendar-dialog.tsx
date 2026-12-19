"use client";

import { Button } from "@astryxdesign/core/Button";
import type { ISODateString as ISODate } from "@astryxdesign/core/Calendar";
import { DateInput } from "@astryxdesign/core/DateInput";
import { DialogHeader } from "@astryxdesign/core/Dialog";
import { Icon } from "@astryxdesign/core/Icon";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { CalendarPlus, ExternalLink } from "lucide-react";
import { useState } from "react";
import {
  buildIcs,
  googleCalendarUrl,
  type TripEvent,
} from "@/lib/calendar/trip-event";
import type { RegionShape } from "@/lib/geo/types";
import { downloadBlob } from "@/lib/share/share-file";
import { ResponsiveDialog } from "./responsive-dialog";

const LENGTHS = [
  { nights: 0, label: "당일" },
  { nights: 1, label: "1박 2일" },
  { nights: 2, label: "2박 3일" },
];


/** YYYY-MM-DD (기기 시간대 기준) */
function isoDate(date: Date): ISODate {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}` as ISODate;
}

/** 다가오는 토요일 (오늘이 토요일이면 다음 주) */
function nextSaturday(today = new Date()): ISODate {
  const date = new Date(today);
  date.setDate(date.getDate() + ((6 - date.getDay() + 7) % 7 || 7));
  return isoDate(date);
}

interface TripCalendarDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  region: RegionShape;
}

/**
 * 뽑은 여행지를 캘린더 일정으로 넣는다.
 * 캘린더 파일(.ics)은 기기에서 만들어 저장하고, Google 캘린더는 일정 추가 화면을 연다.
 */
export function TripCalendarDialog({
  open,
  onOpenChange,
  region,
}: TripCalendarDialogProps) {
  const [start, setStart] = useState<ISODate>(nextSaturday);
  const [nights, setNights] = useState(0);
  const [saved, setSaved] = useState(false);

  const place = `${region.parentName ?? ""} ${region.name}`.trim();
  const event: TripEvent = {
    title: `여행: ${place}`,
    description: `mapic 에서 뽑은 다음 여행지예요. 다녀와서 ${region.name}을(를) 내 사진으로 채워 주세요.`,
    start,
    nights,
    uid: `${region.id}-${start}@mapic`,
  };

  const saveIcs = () => {
    const blob = new Blob([buildIcs(event)], {
      type: "text/calendar;charset=utf-8",
    });
    downloadBlob(blob, `mapic-${region.code}.ics`);
    setSaved(true);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) setSaved(false);
    onOpenChange(next);
  };

  return (
    <ResponsiveDialog
      isOpen={open}
      onOpenChange={handleOpenChange}
      label="캘린더에 추가"
      width={400}
    >
      <VStack gap={4}>
        <DialogHeader
          title="캘린더에 추가"
          subtitle={`${place} 여행 날짜를 정해 두면 전날 알려드려요.`}
          onOpenChange={handleOpenChange}
        />
        <DateInput
          label="출발일"
          value={start}
          min={isoDate(new Date())}
          onChange={(v) => v && setStart(v)}
        />
        <SegmentedControl
          label="일정"
          layout="fill"
          value={String(nights)}
          onChange={(v) => setNights(Number(v))}
        >
          {LENGTHS.map((l) => (
            <SegmentedControlItem
              key={l.nights}
              value={String(l.nights)}
              label={l.label}
            />
          ))}
        </SegmentedControl>
        <VStack gap={2}>
          <Button
            label="캘린더 파일로 추가"
            variant="primary"
            size="lg"
            width="100%"
            icon={<Icon icon={CalendarPlus} />}
            onClick={saveIcs}
          />
          <Button
            label="Google 캘린더에서 열기"
            size="lg"
            width="100%"
            icon={<Icon icon={ExternalLink} />}
            href={googleCalendarUrl(event)}
            target="_blank"
          />
        </VStack>
        <Text type="supporting" color="secondary" justify="center">
          <span aria-live="polite">
            {saved
              ? "받은 파일을 열면 기기 캘린더에 일정이 추가돼요."
              : "캘린더 파일은 이 기기에서 만들어져요."}
          </span>
        </Text>
      </VStack>
    </ResponsiveDialog>
  );
}
