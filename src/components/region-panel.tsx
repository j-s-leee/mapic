"use client";

import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { AspectRatio } from "@astryxdesign/core/AspectRatio";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { SelectableCard } from "@astryxdesign/core/SelectableCard";
import { SelectableCardGroup } from "@astryxdesign/core/SelectableCardGroup";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import {
  CalendarPlus,
  Crop,
  Flag,
  ImagePlus,
  MapPin,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { MapArea } from "@/lib/geo/types";
import type { PhotoCrop } from "@/lib/travel/crop";
import { samplePhotosFor } from "@/lib/travel/samples";
import type { Photo, RegionSelection } from "@/lib/travel/types";
import type { TravelState } from "@/lib/travel/use-travel";
import { CropEditor } from "./crop-editor";

interface RegionPanelProps {
  /** 시/군/구 또는 그룹(서울특별시, 수원시 등) */
  area: MapArea;
  /** 그룹이면 구성 지역 전체의 사진 */
  photos: Photo[];
  selection: RegionSelection | undefined;
  /** 그룹일 때 방문한 구성 지역 수 */
  visitedMembers?: number;
  /** 뽑기로 정한 다음 여행지인지 */
  isChallenge?: boolean;
  travel: Pick<
    TravelState,
    "imageUrl" | "ensureUrls" | "deletePhoto" | "photoSize"
  >;
  onApply: (photoId: string, crop?: PhotoCrop) => Promise<void>;
  onClear: () => Promise<void>;
  onUpload: () => void;
  onClose: () => void;
  /** 도전 중인 곳을 캘린더 일정으로 추가 */
  onAddToCalendar?: () => void;
}

type PhotoTab = "mine" | "samples";

/** 지역 클릭 시 표시되는 사진 목록 (모바일: BottomSheet, 데스크톱: 오른쪽 패널) */
export function RegionPanel({
  area,
  photos,
  selection,
  visitedMembers = 0,
  isChallenge = false,
  travel,
  onApply,
  onClear,
  onUpload,
  onClose,
  onAddToCalendar,
}: RegionPanelProps) {
  const samples = useMemo(() => samplePhotosFor(area.id), [area.id]);
  const [pending, setPending] = useState<string | null>(
    selection?.photoId ?? null,
  );
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tab, setTab] = useState<PhotoTab>(
    photos.length > 0 ? "mine" : "samples",
  );

  const { ensureUrls, imageUrl, deletePhoto, photoSize } = travel;
  const visible = tab === "mine" ? photos : samples;
  useEffect(() => {
    void ensureUrls(
      visible.map((p) => p.id),
      "thumbnail",
    );
  }, [visible, ensureUrls]);

  const dirty = pending !== null && pending !== selection?.photoId;
  const currentUrl = selection ? imageUrl(selection.photoId) : null;
  const currentSize = selection ? photoSize(selection.photoId) : [1, 1];
  // 직접 올린 사진만 지울 수 있다 (샘플 제외)
  const deletable =
    pending !== null && photos.some((p) => p.id === pending && !p.sample);

  const summary = [
    area.kind === "group" &&
      `구 ${visitedMembers} / ${area.memberIds.length} 방문`,
    `내 사진 ${photos.length}장`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <VStack height="100%" gap={0}>
      <HStack
        gap={3}
        vAlign="start"
        paddingInline={4}
        paddingBlockStart={4}
        paddingBlockEnd={3}
      >
        <VStack gap={0.5} width="100%">
          <Text type="supporting" color="secondary">
            {area.parentName ?? "대한민국"}
          </Text>
          <Heading level={2} maxLines={1}>
            {area.name}
          </Heading>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text color="secondary">{summary}</Text>
            {selection && (
              <Badge
                label="방문"
                variant="success"
                icon={<Icon icon={MapPin} />}
              />
            )}
            {isChallenge && (
              <Badge
                label="도전 중"
                variant="info"
                icon={<Icon icon={Flag} />}
              />
            )}
          </HStack>
          {isChallenge && onAddToCalendar && (
            <Button
              label="여행 날짜 캘린더에 추가"
              size="sm"
              icon={<Icon icon={CalendarPlus} />}
              onClick={onAddToCalendar}
            />
          )}
        </VStack>
        <IconButton
          label="닫기"
          variant="ghost"
          icon={<Icon icon={X} />}
          onClick={onClose}
        />
      </HStack>

      {editing && selection && currentUrl ? (
        <VStack
          gap={0}
          height="100%"
          minHeight={0}
          paddingInline={4}
          paddingBlockEnd={4}
        >
          <CropEditor
            area={area}
            url={currentUrl}
            imageWidth={currentSize[0]}
            imageHeight={currentSize[1]}
            initial={selection.crop}
            onCancel={() => setEditing(false)}
            onSave={async (crop) => {
              await onApply(selection.photoId, crop);
              setEditing(false);
            }}
          />
        </VStack>
      ) : (
        <>
          <HStack gap={2} vAlign="center" hAlign="between" paddingInline={4}>
            <TabList
              value={tab}
              onChange={(v) => setTab(v as PhotoTab)}
              size="sm"
              edge="outsetStart"
            >
              <Tab value="mine" label={`내 사진 ${photos.length}`} />
              <Tab value="samples" label="샘플 사진" />
            </TabList>
            <Button
              label="사진 추가"
              size="sm"
              variant="ghost"
              icon={<Icon icon={ImagePlus} />}
              onClick={onUpload}
            />
          </HStack>

          <VStack gap={3} padding={4} isScrollable height="100%" minHeight={0}>
            {area.kind === "group" && !selection && (
              <Banner
                status="info"
                title={`줌 아웃 했을 때 ${area.name} 전체에 보일 사진을 고르세요`}
                description="지정하지 않으면 가장 최근에 지정한 구의 사진이 보입니다."
              />
            )}
            {tab === "mine" && photos.length === 0 ? (
              <EmptyState
                isCompact
                icon={<Icon icon={ImagePlus} size="lg" />}
                title="아직 사진이 없어요"
                description={`${area.name}에서 찍은 사진을 올리면 여기서 고를 수 있어요.`}
                actions={
                  <Button
                    label="사진 업로드"
                    variant="primary"
                    icon={<Icon icon={ImagePlus} />}
                    onClick={onUpload}
                  />
                }
              />
            ) : (
              <SelectableCardGroup
                label="대표 사진 고르기"
                isLabelHidden
                value={pending}
                onChange={(v: string) => setPending(v)}
                controlClassName="grid! grid-cols-3 gap-2"
              >
                {visible.map((p) => {
                  const url = imageUrl(p.id);
                  const isCurrent = selection?.photoId === p.id;
                  return (
                    <SelectableCard
                      key={p.id}
                      value={p.id}
                      padding={0}
                      label={`${p.fileName}${isCurrent ? " (대표 사진)" : ""}`}
                    >
                      <AspectRatio ratio={1} fit="cover">
                        {url ? (
                          // eslint-disable-next-line @next/next/no-img-element -- 기기에 저장된 blob/data 이미지
                          <img src={url} alt="" draggable={false} />
                        ) : (
                          <span />
                        )}
                      </AspectRatio>
                      {isCurrent && (
                        <span className="absolute bottom-1.5 left-1.5">
                          <Badge label="대표" variant="neutral" />
                        </span>
                      )}
                    </SelectableCard>
                  );
                })}
              </SelectableCardGroup>
            )}
          </VStack>

          <HStack gap={2} padding={4} vAlign="center">
            {deletable && (
              <IconButton
                label="선택한 사진 삭제"
                tooltip="선택한 사진 삭제"
                variant="ghost"
                icon={<Icon icon={Trash2} />}
                onClick={() => setConfirmDelete(true)}
              />
            )}
            {selection && <Button label="해제" clickAction={onClear} />}
            {selection && !dirty && (
              <Button
                label="위치 조정"
                width="100%"
                icon={<Icon icon={Crop} />}
                isDisabled={!currentUrl}
                onClick={() => setEditing(true)}
              />
            )}
            {(dirty || !selection) && (
              <Button
                label="지도에 적용"
                variant="primary"
                width="100%"
                isDisabled={!dirty}
                clickAction={async () => {
                  if (pending) await onApply(pending);
                }}
              />
            )}
          </HStack>
        </>
      )}

      <AlertDialog
        isOpen={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="이 사진을 삭제할까요?"
        description="이 기기에서 사진이 지워지고, 대표 사진이었다면 지도에서도 빠져요."
        actionLabel="삭제"
        cancelLabel="취소"
        onAction={async () => {
          if (pending) await deletePhoto(pending);
          setPending(
            selection?.photoId === pending
              ? null
              : (selection?.photoId ?? null),
          );
          setConfirmDelete(false);
        }}
      />
    </VStack>
  );
}
