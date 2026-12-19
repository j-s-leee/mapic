"use client";

import { Download, Loader2, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  renderShareImage,
  SHARE_IMAGE_SIZE,
  type ShareImageInput,
} from "@/lib/share/render-share-image";
import { canShareFile, downloadBlob, shareFile } from "@/lib/share/share-file";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 거리 표시 여부는 이 대화상자에서 고른다. */
  input: Omit<ShareImageInput, "distanceKm">;
  /** 거주지가 없으면 null */
  distanceKm: number | null;
}

interface Rendered {
  key: string;
  file: File | null;
  url: string | null;
  error: string | null;
}

/**
 * 뽑기 결과 이미지 미리보기와 저장·공유.
 * 이미지는 기기 안에서 만들어지고 어디에도 업로드되지 않는다.
 */
export function ShareDialog({
  open,
  onOpenChange,
  input,
  distanceKm,
}: ShareDialogProps) {
  // 거리는 사는 곳을 짐작하게 할 수 있으므로 기본으로 숨긴다.
  const [showDistance, setShowDistance] = useState(false);
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fileName = `mapic-next-trip-${input.target.code}.png`;
  const key = `${input.target.id}:${showDistance}`;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let url: string | null = null;
    renderShareImage({
      ...input,
      distanceKm: showDistance ? distanceKm : null,
    })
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
    // input 은 열려 있는 동안 바뀌지 않는다 (뽑기 결과가 정해진 뒤에만 연다).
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
    const { parentName, name } = input.target;
    try {
      const result = await shareFile(file, {
        title: "mapic 다음 여행지",
        text: `다음 여행지는 ${parentName ?? ""} ${name}! 내 사진으로 채우는 여행 지도 mapic`,
      });
      if (result === "shared") setNotice("공유했어요.");
    } catch {
      setNotice("공유하지 못했어요. 이미지 저장을 이용해 주세요.");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setNotice(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-md gap-3">
        <DialogHeader>
          <DialogTitle>결과 이미지 공유</DialogTitle>
          <DialogDescription>
            이미지는 이 기기에서 만들어지고 어디에도 업로드되지 않아요.
          </DialogDescription>
        </DialogHeader>

        <div
          className="relative mx-auto w-full max-w-[280px] overflow-hidden rounded-xl border border-border bg-muted sm:max-w-[320px]"
          style={{
            aspectRatio: `${SHARE_IMAGE_SIZE.width} / ${SHARE_IMAGE_SIZE.height}`,
          }}
        >
          {current?.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- 기기에서 만든 blob 이미지
            <img
              src={current.url}
              alt={`다음 여행지 ${input.target.parentName ?? ""} ${input.target.name} 결과 이미지`}
              className="size-full object-contain"
            />
          ) : current?.error ? (
            <p className="flex size-full items-center justify-center p-4 text-center text-sm text-destructive">
              {current.error}
            </p>
          ) : (
            <div className="flex size-full items-center justify-center text-muted-foreground">
              <Loader2 className="size-6 animate-spin" />
              <span className="sr-only">이미지 만드는 중</span>
            </div>
          )}
        </div>

        {distanceKm !== null && (
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[var(--primary)]"
              checked={showDistance}
              onChange={(e) => setShowDistance(e.target.checked)}
            />
            <span>
              집에서 거리 표시
              <span className="block text-xs text-muted-foreground">
                사는 곳을 짐작할 수 있어 기본으로 숨겨요
              </span>
            </span>
          </label>
        )}

        <div className="flex gap-2">
          <Button
            variant={shareable ? "outline" : "default"}
            className="h-11 flex-1"
            disabled={!file}
            onClick={save}
          >
            <Download /> 이미지 저장
          </Button>
          {shareable && (
            <Button
              className="h-11 flex-1"
              disabled={!file}
              onClick={() => void share()}
            >
              <Share2 /> 공유하기
            </Button>
          )}
        </div>
        <p className="min-h-4 text-center text-xs text-muted-foreground" aria-live="polite">
          {notice ??
            (file && !shareable
              ? "이 브라우저는 바로 공유를 지원하지 않아요. 저장한 이미지를 올려 주세요."
              : "")}
        </p>
      </DialogContent>
    </Dialog>
  );
}
