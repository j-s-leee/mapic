"use client";

import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DialogHeader } from "@astryxdesign/core/Dialog";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { List, ListItem } from "@astryxdesign/core/List";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { Dices, Map as MapIcon, Share2, Trophy } from "lucide-react";
import { useState } from "react";
import {
  milestoneOf,
  nextGoal,
  type Level1Progress,
} from "@/lib/travel/progress";
import { ResponsiveDialog } from "./responsive-dialog";

interface TravelStatsProps {
  totalRegions: number;
  visitedCount: number;
  photoCount: number;
  progress: Level1Progress[];
  /** 좁은 화면: 방문 지역만 보여준다 */
  isCompact?: boolean;
  /** 시/도를 누르면 지도에서 해당 지역으로 이동 */
  onFocusLevel1: (id: string) => void;
  onShareMap: () => void;
  onShareLevel1: (progress: Level1Progress) => void;
  /** 이 시/도의 남은 빈칸에서 다음 여행지 뽑기 */
  onDrawLevel1: (progress: Level1Progress) => void;
  /** 시트 맨 아래 (백업) */
  footer?: React.ReactNode;
}

/**
 * 상단 방문 수와 "여행 기록" 시트.
 * 시/도 완성 트로피, 다음 목표(거의 다 채운 시/도), 기념 단계, 공유를 모은다.
 */
export function TravelStats({
  totalRegions,
  visitedCount,
  photoCount,
  progress,
  isCompact = false,
  onFocusLevel1,
  onShareMap,
  onShareLevel1,
  onDrawLevel1,
  footer,
}: TravelStatsProps) {
  const [open, setOpen] = useState(false);
  const rate = totalRegions ? (visitedCount / totalRegions) * 100 : 0;
  const completed = progress.filter((p) => p.completed);
  const goal = nextGoal(progress);
  const { reached, next } = milestoneOf(visitedCount, totalRegions);
  // 다음 기념 단계까지의 진행 (이전 단계 → 다음 단계 구간)
  const from = reached ?? 0;

  /** 시트를 닫고 나서 다음 동작 (시트가 지도·다른 시트를 가리지 않게) */
  const then = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <HStack gap={isCompact ? 2 : 4} vAlign="center">
      <Stat label="방문 지역" value={`${visitedCount} / ${totalRegions}`} />
      {!isCompact && (
        <>
          <Stat label="방문율" value={`${rate.toFixed(1)}%`} />
          <Stat label="등록 사진" value={`${photoCount.toLocaleString()}장`} />
        </>
      )}
      <Button
        label={completed.length > 0 ? `기록 ${completed.length}` : "기록"}
        variant="ghost"
        size="sm"
        isIconOnly={isCompact && completed.length === 0}
        icon={<Icon icon={Trophy} />}
        tooltip={isCompact ? "여행 기록" : undefined}
        onClick={() => setOpen(true)}
      />

      <ResponsiveDialog
        isOpen={open}
        onOpenChange={setOpen}
        label="여행 기록"
        width={440}
        maxHeight="92dvh"
      >
        <VStack gap={4}>
          <DialogHeader
            title="여행 기록"
            subtitle={`${totalRegions}곳 중 ${visitedCount}곳을 내 사진으로 채웠어요`}
            onOpenChange={setOpen}
          />

          {next !== null && (
            <ProgressBar
              label={`다음 기념까지 ${next - visitedCount}곳`}
              value={visitedCount - from}
              max={next - from}
              hasValueLabel
              formatValueLabel={() => `${visitedCount} / ${next}곳`}
            />
          )}
          <Button
            label="내 여행 지도 공유"
            variant="primary"
            width="100%"
            icon={<Icon icon={Share2} />}
            onClick={then(onShareMap)}
          />

          {goal && (
            <Card variant="muted" padding={3}>
              <VStack gap={2}>
                <Text type="label" color="accent">
                  다음 목표
                </Text>
                <HStack gap={2} vAlign="center">
                  <Heading level={3}>{goal.name}</Heading>
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    {goal.visited} / {goal.total}
                  </Text>
                </HStack>
                <ProgressBar
                  label={`${goal.name} 진행률`}
                  isLabelHidden
                  value={goal.visited}
                  max={goal.total}
                />
                <Text type="supporting" color="secondary">
                  {goal.remaining}곳만 더 채우면 {goal.name} 완성 트로피를
                  받아요
                </Text>
                <HStack gap={2}>
                  <Button
                    label="남은 곳 뽑기"
                    width="100%"
                    icon={<Icon icon={Dices} />}
                    onClick={then(() => onDrawLevel1(goal))}
                  />
                  <IconButton
                    label={`${goal.name} 지도에서 보기`}
                    tooltip="지도에서 보기"
                    icon={<Icon icon={MapIcon} />}
                    onClick={then(() => onFocusLevel1(goal.id))}
                  />
                  <IconButton
                    label={`${goal.name} 진행 공유`}
                    tooltip="공유"
                    icon={<Icon icon={Share2} />}
                    onClick={then(() => onShareLevel1(goal))}
                  />
                </HStack>
              </VStack>
            </Card>
          )}

          <VStack gap={1}>
            <Text type="label">완성한 시/도 {completed.length}곳</Text>
            {completed.length === 0 ? (
              <Text type="supporting" color="secondary">
                시/도 하나의 시/군/구를 모두 채우면 트로피를 받아요.
              </Text>
            ) : (
              <List density="compact">
                {completed.map((p) => (
                  <ListItem
                    key={p.id}
                    label={p.name}
                    description={`${p.total}곳 모두 채움`}
                    startContent={<Icon icon={Trophy} color="accent" />}
                    endContent={
                      <IconButton
                        label={`${p.name} 트로피 공유`}
                        tooltip="트로피 공유"
                        variant="ghost"
                        size="sm"
                        icon={<Icon icon={Share2} />}
                        onClick={then(() => onShareLevel1(p))}
                      />
                    }
                  />
                ))}
              </List>
            )}
          </VStack>

          <VStack gap={1}>
            <Text type="label">시/도별</Text>
            <Text type="supporting" color="secondary">
              누르면 지도에서 해당 지역으로 이동해요
            </Text>
            <List density="compact">
              {progress.map((p) => (
                <ListItem
                  key={p.id}
                  label={p.name}
                  startContent={
                    p.completed ? (
                      <Icon icon={Trophy} size="sm" color="accent" />
                    ) : undefined
                  }
                  endContent={
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      {p.visited} / {p.total}
                    </Text>
                  }
                  description={
                    <ProgressBar
                      label={`${p.name} 방문율`}
                      isLabelHidden
                      value={p.visited}
                      max={p.total}
                    />
                  }
                  onClick={then(() => onFocusLevel1(p.id))}
                />
              ))}
            </List>
          </VStack>
          {footer}
        </VStack>
      </ResponsiveDialog>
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
