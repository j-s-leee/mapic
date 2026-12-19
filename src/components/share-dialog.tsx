"use client";

import { AspectRatio } from "@astryxdesign/core/AspectRatio";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { Download, ImageOff, Link2, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { CountryMap } from "@/lib/geo/types";
import {
  cardFileName,
  cardKey,
  cardShareMessage,
  cardText,
  type ShareCard,
} from "@/lib/share/cards";
import {
  renderShareImage,
  SHARE_LAYOUTS,
  type ShareFormat,
} from "@/lib/share/render-share-image";
import { drawLinkPath, drawLinkTitle } from "@/lib/share/draw-link";
import { canShareFile, downloadBlob, shareFile } from "@/lib/share/share-file";
import { ResponsiveDialog } from "./responsive-dialog";
import type { AreaFill } from "./travel-map";

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  map: CountryMap;
  /** 지도와 같은 대표 사진 */
  fills: Map<string, AreaFill>;
  visitedCount: number;
  /**
   * 공유할 카드. 뽑기 카드의 distanceKm 는 넣을 수 있는 거리이고,
   * 실제로 넣을지는 이 대화상자에서 고른다 (거주지가 없으면 null).
   */
  card: ShareCard;
}

const FORMATS: { id: ShareFormat; label: string; description: string }[] = [
  { id: "feed", label: "피드", description: "4:5 세로" },
  { id: "story", label: "스토리", description: "9:16 전체 화면" },
];

/** 사진 가리기 선택은 다음 공유에도 그대로 쓴다. */
const HIDE_PHOTOS_KEY = "mapic:share-hide-photos";

function readHidePhotos() {
  try {
    return localStorage.getItem(HIDE_PHOTOS_KEY) === "1";
  } catch {
    return false;
  }
}

const TITLES: Record<ShareCard["kind"], string> = {
  draw: "결과 공유",
  map: "내 여행 지도 공유",
  level1: "시/도 기록 공유",
};

interface Rendered {
  key: string;
  file: File | null;
  url: string | null;
  error: string | null;
}

/**
 * 공유 이미지(뽑기 결과·내 여행 지도·시/도 트로피) 미리보기와 저장·공유.
 * 이미지는 기기 안에서 만들어지고 어디에도 업로드되지 않는다.
 */
export function ShareDialog({
  open,
  onOpenChange,
  map,
  fills,
  visitedCount,
  card: baseCard,
}: ShareDialogProps) {
  const distanceKm = baseCard.kind === "draw" ? baseCard.distanceKm : null;
  // 거리는 사는 곳을 짐작하게 할 수 있으므로 기본으로 숨긴다.
  const [showDistance, setShowDistance] = useState(false);
  const [hidePhotos, setHidePhotosState] = useState(readHidePhotos);
  const setHidePhotos = (value: boolean) => {
    setHidePhotosState(value);
    try {
      localStorage.setItem(HIDE_PHOTOS_KEY, value ? "1" : "0");
    } catch {
      // 저장하지 못해도 이번에는 적용된다.
    }
  };
  const [format, setFormat] = useState<ShareFormat>("feed");
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const card: ShareCard =
    baseCard.kind === "draw"
      ? { ...baseCard, distanceKm: showDistance ? distanceKm : null }
      : baseCard;
  const fileName = cardFileName(card, format);
  const key = `${cardKey(card)}:${format}:${hidePhotos}:${fills.size}`;
  const layout = SHARE_LAYOUTS[format];
  const text = cardText(card, visitedCount, map.regions.length);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let url: string | null = null;
    renderShareImage({ map, fills, card, visitedCount, format, hidePhotos })
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        const file = new File([blob], fileName, { type: "image/png" });
        setRendered({ key, file, url, error: null });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setRendered({
          key,
          file: null,
          url: null,
          error: e instanceof Error ? e.message : "이미지를 만들지 못했어요",
        });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
    // 카드 내용·형식·사진 수가 key 에 들어 있다. 대표 사진 주소 같은 나머지는 열린 동안 바뀌지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key]);

  const current = rendered?.key === key ? rendered : null;
  const file = current?.file ?? null;
  const shareable = useMemo(() => (file ? canShareFile(file) : false), [file]);

  const save = () => {
    if (!file) return;
    downloadBlob(file, fileName);
    setNotice("이미지를 저장했어요.");
  };

  const share = async () => {
    if (!file) return;
    try {
      const result = await shareFile(
        file,
        cardShareMessage(card, visitedCount),
      );
      if (result === "shared") setNotice("공유했어요.");
    } catch {
      setNotice("공유하지 못했어요. 이미지 저장을 이용해 주세요.");
    }
  };

  /**
   * 뽑기 결과 링크. 메신저에서 미리보기 카드로 보이고, 받은 사람이 눌러 바로 뽑아볼 수 있다.
   * 공유 시트가 있으면 열고, 없으면 주소를 복사한다.
   */
  const shareLink = async () => {
    if (card.kind !== "draw") return;
    const url = new URL(
      drawLinkPath(card.target.id),
      window.location.origin,
    ).toString();
    const place = `${card.target.parentName ?? ""} ${card.target.name}`.trim();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: drawLinkTitle(place),
          text: `${drawLinkTitle(place)} 나도 안 가본 곳 중에서 뽑아볼래?`,
          url,
        });
        setNotice("링크를 공유했어요.");
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNotice("링크를 복사했어요. 메신저에 붙여 넣어 보내세요.");
    } catch {
      setNotice(url);
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) setNotice(null);
    onOpenChange(next);
  };
  const hint =
    notice ??
    (file && !shareable
      ? "이 브라우저는 바로 공유를 지원하지 않아요. 저장한 이미지를 올려 주세요."
      : file && format === "story"
        ? "공유하기 → Instagram 에서 '스토리'를 고르세요."
        : null);

  return (
    <ResponsiveDialog
      isOpen={open}
      onOpenChange={handleOpenChange}
      label="이미지 공유"
      width={440}
      maxHeight="92dvh"
    >
      <VStack gap={4}>
        <DialogHeader
          title={TITLES[card.kind]}
          subtitle={
            card.kind === "draw"
              ? "이미지는 이 기기에서 만들어져요. 링크에는 뽑힌 지역만 담겨요."
              : "이미지는 이 기기에서 만들어지고 어디에도 업로드되지 않아요."
          }
          onOpenChange={handleOpenChange}
        />

        <SegmentedControl
          label="이미지 형식"
          layout="fill"
          value={format}
          onChange={(v) => {
            setFormat(v as ShareFormat);
            setNotice(null);
          }}
        >
          {FORMATS.map((f) => (
            <SegmentedControlItem
              key={f.id}
              value={f.id}
              label={`${f.label} · ${f.description}`}
            />
          ))}
        </SegmentedControl>

        <Center>
          {/* 세로로 긴 스토리도 작은 화면에서 버튼이 밀려나지 않도록 높이 기준으로 줄인다. */}
          <div
            className={
              format === "story"
                ? "w-[min(200px,calc(40dvh*9/16))] sm:w-[min(230px,calc(46dvh*9/16))]"
                : "w-[min(280px,calc(40dvh*4/5))] sm:w-[min(320px,calc(46dvh*4/5))]"
            }
          >
            <AspectRatio ratio={layout.width / layout.height} fit="contain">
              {current?.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- 기기에서 만든 blob 이미지
                <img
                  src={current.url}
                  alt={`${text.kicker} ${text.parent ?? ""} ${text.title} 이미지`}
                  className="rounded-md border border-border"
                />
              ) : (
                <Center height="100%" padding={4}>
                  {current?.error ? (
                    <VStack gap={2} hAlign="center">
                      <Icon icon={ImageOff} size="lg" color="error" />
                      <Text
                        type="supporting"
                        color="secondary"
                        justify="center"
                      >
                        {current.error}
                      </Text>
                    </VStack>
                  ) : (
                    <Spinner size="lg" aria-label="이미지 만드는 중" />
                  )}
                </Center>
              )}
            </AspectRatio>
          </div>
        </Center>

        <CheckboxInput
          label="내 사진 가리기"
          description="가본 곳을 사진 대신 색으로 칠해요"
          value={hidePhotos}
          onChange={(checked) => setHidePhotos(checked)}
        />

        {distanceKm !== null && (
          <CheckboxInput
            label="집에서 거리 표시"
            description="사는 곳을 짐작할 수 있어 기본으로 숨겨요"
            value={showDistance}
            onChange={(checked) => setShowDistance(checked)}
          />
        )}

        <HStack gap={2}>
          <Button
            label="이미지 저장"
            variant={shareable ? "secondary" : "primary"}
            size="lg"
            width="100%"
            icon={<Icon icon={Download} />}
            isDisabled={!file}
            onClick={save}
          />
          {shareable && (
            <Button
              label="공유하기"
              variant="primary"
              size="lg"
              width="100%"
              icon={<Icon icon={Share2} />}
              isDisabled={!file}
              clickAction={share}
            />
          )}
        </HStack>
        {card.kind === "draw" && (
          <Button
            label="링크로 공유"
            variant="ghost"
            size="lg"
            width="100%"
            icon={<Icon icon={Link2} />}
            tooltip="받은 사람이 결과를 보고 직접 뽑아볼 수 있어요"
            clickAction={shareLink}
          />
        )}
        {hint && (
          <Text type="supporting" color="secondary" justify="center">
            <span aria-live="polite">{hint}</span>
          </Text>
        )}
      </VStack>
    </ResponsiveDialog>
  );
}
