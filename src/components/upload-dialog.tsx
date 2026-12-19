"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DialogHeader } from "@astryxdesign/core/Dialog";
import { FileInput } from "@astryxdesign/core/FileInput";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { List, ListItem } from "@astryxdesign/core/List";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Text } from "@astryxdesign/core/Text";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { VStack } from "@astryxdesign/core/VStack";
import { ImagePlus, LocateFixed, MapPinOff, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { locateRegion } from "@/lib/geo/locate";
import type { RegionShape } from "@/lib/geo/types";
import { processPhoto, type ProcessedPhoto } from "@/lib/photos/process";
import type { NewPhoto } from "@/lib/travel/types";
import { mapLimit } from "@/lib/concurrency";
import { uuid } from "@/lib/uuid";
import { RegionSelect } from "./region-select";
import { ResponsiveDialog } from "./responsive-dialog";

interface Draft {
  key: string;
  fileName: string;
  status: "processing" | "ready" | "error";
  error?: string;
  processed?: ProcessedPhoto;
  previewUrl?: string;
  regionId: string;
  regionSource: "gps" | "manual";
}

interface UploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  regions: RegionShape[];
  /** GPS 가 없는 사진에 기본으로 지정할 지역 (지역 패널에서 열었을 때) */
  defaultRegionId: string | null;
  /** 이미 대표 사진이 있는 지역 */
  filledRegionIds: ReadonlySet<string>;
  onSubmit: (
    photos: NewPhoto[],
    options: { fillEmptyRegions: boolean },
  ) => Promise<void>;
}

/** 이보다 많이 고르면 한 장씩 나열하지 않고 요약해서 보여준다. */
const BULK_THRESHOLD = 6;
/** 동시에 디코딩하는 사진 수. 휴대폰 메모리를 넘지 않도록 작게 둔다. */
const PROCESS_CONCURRENCY = 3;

export function UploadDialog({
  open,
  onOpenChange,
  regions,
  defaultRegionId,
  filledRegionIds,
  onSubmit,
}: UploadDialogProps) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [fillEmpty, setFillEmpty] = useState(true);

  const regionById = useMemo(
    () => new Map(regions.map((r) => [r.id, r])),
    [regions],
  );

  // 닫힐 때 미리보기 URL 정리
  useEffect(() => {
    if (open) return;
    setDrafts((prev) => {
      for (const d of prev) if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
      return [];
    });
  }, [open]);

  const addFiles = async (files: File[]) => {
    if (!files.length) return;
    const incoming = [...files].map<Draft>((f) => ({
      key: uuid(),
      fileName: f.name,
      status: "processing",
      regionId: defaultRegionId ?? "",
      regionSource: "manual",
    }));
    setDrafts((prev) => [...prev, ...incoming]);

    await mapLimit([...files], PROCESS_CONCURRENCY, async (file, i) => {
      const key = incoming[i].key;
      try {
        const processed = await processPhoto(file);
        const located =
          processed.latitude !== null && processed.longitude !== null
            ? locateRegion(regions, processed.longitude, processed.latitude)
            : null;
        const previewUrl = URL.createObjectURL(processed.thumbnail);
        setDrafts((prev) =>
          prev.map((d) =>
            d.key === key
              ? {
                  ...d,
                  status: "ready",
                  processed,
                  previewUrl,
                  regionId: located?.id ?? d.regionId,
                  regionSource: located ? "gps" : "manual",
                }
              : d,
          ),
        );
      } catch (e) {
        setDrafts((prev) =>
          prev.map((d) =>
            d.key === key
              ? {
                  ...d,
                  status: "error",
                  error:
                    e instanceof Error ? e.message : "이미지를 읽지 못했습니다",
                }
              : d,
          ),
        );
      }
    });
  };

  const remove = (key: string) =>
    setDrafts((prev) => {
      const d = prev.find((x) => x.key === key);
      if (d?.previewUrl) URL.revokeObjectURL(d.previewUrl);
      return prev.filter((x) => x.key !== key);
    });

  const ready = drafts.filter((d) => d.status === "ready");
  const processingCount = drafts.filter(
    (d) => d.status === "processing",
  ).length;
  const processing = processingCount > 0;
  const failed = drafts.filter((d) => d.status === "error");
  // 지역이 없는 사진은 등록하지 않는다 (사진이 많을 때 한 장씩 고르게 하지 않기 위해).
  const placed = ready.filter((d) => d.regionId);
  const unplaced = ready.filter((d) => !d.regionId);
  const gpsPlaced = placed.filter((d) => d.regionSource === "gps");
  const placedRegions = new Set(placed.map((d) => d.regionId));
  const newRegionCount = [...placedRegions].filter(
    (id) => !filledRegionIds.has(id),
  ).length;
  const canSubmit = placed.length > 0 && !processing;
  const isBulk = drafts.length > BULK_THRESHOLD;
  // 위치가 빠진 사진이 대부분이면 기기가 위치 정보를 지운 경우가 많다.
  const mostlyNoGps =
    ready.length >= 3 &&
    ready.filter((d) => d.regionSource !== "gps").length >= ready.length / 2;

  const setRegion = (key: string, regionId: string) =>
    setDrafts((prev) =>
      prev.map((x) =>
        x.key === key ? { ...x, regionId, regionSource: "manual" } : x,
      ),
    );

  const submit = async () => {
    await onSubmit(
      placed.map((d) => {
        const p = d.processed!;
        return {
          original: p.original,
          thumbnail: p.thumbnail,
          meta: {
            regionId: d.regionId,
            regionSource: d.regionSource,
            latitude: p.latitude,
            longitude: p.longitude,
            takenAt: p.takenAt,
            camera: p.camera,
            width: p.width,
            height: p.height,
            fileName: d.fileName,
          },
        };
      }),
      { fillEmptyRegions: fillEmpty && newRegionCount > 0 },
    );
    onOpenChange(false);
  };

  const renderRow = (d: Draft) => {
    const region = regionById.get(d.regionId);
    return (
      <ListItem
        key={d.key}
        align="start"
        startContent={
          <Thumbnail
            src={d.previewUrl}
            alt=""
            label={d.fileName}
            isLoading={d.status === "processing"}
          />
        }
        label={d.fileName}
        description={
          <VStack gap={1.5}>
            {d.status === "error" ? (
              <HStack gap={1} vAlign="center">
                <Icon icon={MapPinOff} size="xsm" color="error" />
                <Text type="supporting" color="secondary">
                  {d.error}
                </Text>
              </HStack>
            ) : d.status === "processing" ? (
              <Text type="supporting" color="secondary">
                EXIF 분석 중…
              </Text>
            ) : d.regionSource === "gps" ? (
              <HStack gap={1} vAlign="center">
                <Icon icon={LocateFixed} size="xsm" color="accent" />
                <Text type="supporting" color="accent">
                  GPS 로 자동 지정: {region?.parentName} {region?.name}
                </Text>
              </HStack>
            ) : (
              <HStack gap={1} vAlign="center">
                <Icon icon={MapPinOff} size="xsm" color="secondary" />
                <Text type="supporting" color="secondary">
                  GPS 없음 · 지역을 선택하세요
                </Text>
              </HStack>
            )}
            {d.status === "ready" && (
              <RegionSelect
                regions={regions}
                value={d.regionId}
                size="sm"
                onChange={(regionId) => setRegion(d.key, regionId)}
              />
            )}
          </VStack>
        }
        endContent={
          <IconButton
            label="목록에서 제거"
            variant="ghost"
            size="sm"
            icon={<Icon icon={X} />}
            onClick={() => remove(d.key)}
          />
        }
      />
    );
  };

  const picker = (
    <FileInput
      label="사진 선택"
      isLabelHidden
      mode={drafts.length === 0 ? "dropzone" : "input"}
      accept="image/*"
      isMultiple
      value={null}
      placeholder={
        drafts.length === 0 ? "사진을 고르거나 끌어다 놓으세요" : "사진 더 추가"
      }
      onChange={(files) => {
        if (!files) return;
        void addFiles(Array.isArray(files) ? files : [files]);
      }}
    />
  );

  return (
    <ResponsiveDialog
      isOpen={open}
      onOpenChange={onOpenChange}
      label="사진 등록"
      width={560}
      purpose="form"
    >
      <VStack gap={4}>
        <DialogHeader
          title="사진 등록"
          subtitle="GPS 정보가 있는 사진은 지역이 자동으로 지정돼요. GPS 가 없으면 지역을 직접 선택하세요."
          onOpenChange={onOpenChange}
        />

        {drafts.length > 0 && !isBulk && (
          <List hasDividers edge="flush">
            {drafts.map(renderRow)}
          </List>
        )}

        {isBulk && (
          <VStack gap={3}>
            {processing && (
              <ProgressBar
                label="사진 분석 중"
                value={drafts.length - processingCount}
                max={drafts.length}
                hasValueLabel
                formatValueLabel={(v, max) => `${v} / ${max}장`}
              />
            )}
            <Card variant="muted" padding={3}>
              <VStack gap={1}>
                <HStack gap={1.5} vAlign="center">
                  <Icon icon={LocateFixed} size="sm" color="accent" />
                  <Text weight="semibold" hasTabularNumbers>
                    위치로 지역 지정 {gpsPlaced.length}장 · {placedRegions.size}
                    곳
                  </Text>
                </HStack>
                {newRegionCount > 0 && (
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    그중 아직 비어 있는 지역 {newRegionCount}곳
                  </Text>
                )}
                {failed.length > 0 && (
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    읽지 못한 사진 {failed.length}장은 빼고 등록해요
                  </Text>
                )}
              </VStack>
            </Card>
          </VStack>
        )}

        {mostlyNoGps && !processing && (
          <Banner
            status="info"
            title="위치 정보가 없는 사진이 많아요"
            description="iPhone 이라면 사진을 고르는 화면의 '옵션'에서 위치 포함을 켜고 다시 골라 보세요. 위치가 없는 사진은 지역을 직접 고를 수 있어요."
          />
        )}

        {isBulk && unplaced.length > 0 && (
          <VStack gap={1}>
            <Text weight="semibold" hasTabularNumbers>
              지역을 모르는 사진 {unplaced.length}장
            </Text>
            <Text type="supporting" color="secondary">
              지역을 고른 사진만 등록돼요. 나머지는 건너뛰어요.
            </Text>
            <List hasDividers edge="flush">
              {unplaced.map(renderRow)}
            </List>
          </VStack>
        )}

        {newRegionCount > 0 && (
          <CheckboxInput
            label={`비어 있는 지역 ${newRegionCount}곳을 바로 채우기`}
            description="지역마다 가장 최근에 찍은 사진으로 채워요. 나중에 바꿀 수 있어요."
            value={fillEmpty}
            onChange={setFillEmpty}
          />
        )}

        {picker}

        <HStack gap={2} hAlign="end">
          <Button label="취소" onClick={() => onOpenChange(false)} />
          <Button
            label={
              placed.length === 0
                ? "등록"
                : unplaced.length > 0
                  ? `${placed.length}장 등록 (${unplaced.length}장 제외)`
                  : `${placed.length}장 등록`
            }
            variant="primary"
            icon={<Icon icon={ImagePlus} />}
            isDisabled={!canSubmit}
            clickAction={submit}
          />
        </HStack>
      </VStack>
    </ResponsiveDialog>
  );
}
