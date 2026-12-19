"use client";

import { Button } from "@astryxdesign/core/Button";
import { DialogHeader } from "@astryxdesign/core/Dialog";
import { FileInput } from "@astryxdesign/core/FileInput";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { VStack } from "@astryxdesign/core/VStack";
import { ImagePlus, LocateFixed, MapPinOff, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { locateRegion } from "@/lib/geo/locate";
import type { RegionShape } from "@/lib/geo/types";
import { processPhoto, type ProcessedPhoto } from "@/lib/photos/process";
import type { NewPhoto } from "@/lib/travel/types";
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
  onSubmit: (photos: NewPhoto[]) => Promise<void>;
}

export function UploadDialog({
  open,
  onOpenChange,
  regions,
  defaultRegionId,
  onSubmit,
}: UploadDialogProps) {
  const [drafts, setDrafts] = useState<Draft[]>([]);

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

    await Promise.all(
      [...files].map(async (file, i) => {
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
      }),
    );
  };

  const remove = (key: string) =>
    setDrafts((prev) => {
      const d = prev.find((x) => x.key === key);
      if (d?.previewUrl) URL.revokeObjectURL(d.previewUrl);
      return prev.filter((x) => x.key !== key);
    });

  const ready = drafts.filter((d) => d.status === "ready");
  const processing = drafts.some((d) => d.status === "processing");
  const missingRegion = ready.some((d) => !d.regionId);
  const canSubmit = ready.length > 0 && !processing && !missingRegion;

  const submit = async () => {
    await onSubmit(
        ready.map((d) => {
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
    );
    onOpenChange(false);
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

        {drafts.length > 0 && (
          <List hasDividers edge="flush">
            {drafts.map((d) => {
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
                          onChange={(regionId) =>
                            setDrafts((prev) =>
                              prev.map((x) =>
                                x.key === d.key
                                  ? { ...x, regionId, regionSource: "manual" }
                                  : x,
                              ),
                            )
                          }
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
            })}
          </List>
        )}

        {picker}

        <HStack gap={2} hAlign="end">
          <Button label="취소" onClick={() => onOpenChange(false)} />
          <Button
            label={ready.length > 0 ? `${ready.length}장 등록` : "등록"}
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
