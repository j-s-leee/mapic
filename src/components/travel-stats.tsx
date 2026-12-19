"use client";

import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { Popover } from "@astryxdesign/core/Popover";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import type { Level1Area, RegionShape } from "@/lib/geo/types";

interface TravelStatsProps {
  regions: RegionShape[];
  level1: Level1Area[];
  visitedIds: Set<string>;
  photoCount: number;
  /** 좁은 화면: 방문 지역만 보여준다 */
  isCompact?: boolean;
  /** 시/도를 누르면 지도에서 해당 지역으로 이동 */
  onFocusLevel1: (area: Level1Area) => void;
}

export function TravelStats({
  regions,
  level1,
  visitedIds,
  photoCount,
  isCompact = false,
  onFocusLevel1,
}: TravelStatsProps) {
  const [open, setOpen] = useState(false);
  const level1ById = useMemo(
    () => new Map(level1.map((a) => [a.id, a])),
    [level1],
  );

  const byLevel1 = useMemo(() => {
    const map = new Map<
      string,
      { name: string; total: number; visited: number }
    >();
    for (const r of regions) {
      const key = r.parentId ?? "";
      const entry = map.get(key) ?? {
        name: r.parentName ?? "",
        total: 0,
        visited: 0,
      };
      entry.total += 1;
      if (visitedIds.has(r.id)) entry.visited += 1;
      map.set(key, entry);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [regions, visitedIds]);

  const visited = visitedIds.size;
  const rate = regions.length ? (visited / regions.length) * 100 : 0;

  return (
    <HStack gap={isCompact ? 2 : 4} vAlign="center">
      <Stat label="방문 지역" value={`${visited} / ${regions.length}`} />
      {!isCompact && (
        <>
          <Stat label="방문율" value={`${rate.toFixed(1)}%`} />
          <Stat label="등록 사진" value={`${photoCount.toLocaleString()}장`} />
        </>
      )}
      <Popover
        label="시/도별 방문 현황"
        isOpen={open}
        onOpenChange={setOpen}
        placement="below"
        alignment="end"
        width={280}
        padding={2}
        content={
          <VStack gap={1}>
            <Text type="supporting" color="secondary">
              누르면 지도에서 해당 지역으로 이동합니다
            </Text>
            <List density="compact">
              {byLevel1.map(([id, s]) => (
                <ListItem
                  key={id}
                  label={s.name}
                  endContent={
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      {s.visited} / {s.total}
                    </Text>
                  }
                  description={
                    <ProgressBar
                      label={`${s.name} 방문율`}
                      isLabelHidden
                      value={s.visited}
                      max={s.total}
                    />
                  }
                  onClick={() => {
                    const area = level1ById.get(id);
                    if (area) onFocusLevel1(area);
                    setOpen(false);
                  }}
                />
              ))}
            </List>
          </VStack>
        }
      >
        <Button
          label="지역별"
          variant="ghost"
          size="sm"
          isIconOnly={isCompact}
          icon={<Icon icon={BarChart3} />}
        />
      </Popover>
    </HStack>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <VStack gap={0}>
      <Text type="supporting" color="secondary">
        {label}
      </Text>
      <Text weight="semibold" hasTabularNumbers>
        {value}
      </Text>
    </VStack>
  );
}
