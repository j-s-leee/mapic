"use client";

import { Download, Loader2, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  renderShareImage,
  SHARE_LAYOUTS,
  type ShareFormat,
  type ShareImageInput,
} from "@/lib/share/render-share-image";
import { canShareFile, downloadBlob, shareFile } from "@/lib/share/share-file";
import { cn } from "@/lib/utils";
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
  /** 거리 표시 여부와 이미지 형식은 이 대화상자에서 고른다. */
  input: Omit<ShareImageInput, "distanceKm" | "format">;
  /** 거주지가 없으면 null */
  distanceKm: number | null;
}

const FORMATS: { id: ShareFormat; label: string; description: string }[] = [
  { id: "feed", label: "피드", description: "4:5 세로" },
  { id: "story", label: "스토리", description: "9:16 전체 화면" },
];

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
  const [format, setFormat] = useState<ShareFormat>("feed");
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fileName = `mapic-next-trip-${input.target.code}${
    format === "story" ? "-story" : ""
  }.png`;
  const key = `${input.target.id}:${showDistance}:${format}`;
  const layout = SHARE_LAYOUTS[format];

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let url: string | null = null;
    renderShareImage({
      ...input,
      distanceKm: showDistance ? distanceKm : null,
      format,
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
          className="grid grid-cols-2 gap-2"
          role="radiogroup"
          aria-label="이미지 형식"
        >
          {FORMATS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={format === f.id}
              onClick={() => {
                setFormat(f.id);
                setNotice(null);
              }}
              className={cn(
                "rounded-xl border px-3 py-2 text-center transition-colors",
                format === f.id
                  ? "border-primary bg-primary/10"
                  : "border-border hover:bg-muted",
              )}
            >
              <span className="block text-sm font-semibold">
                인스타그램 {f.label}
              </span>
              <span className="block text-[11px] text-muted-foreground">
                {f.description}
              </span>
            </button>
          ))}
        </div>

        <div
          className={cn(
            "relative mx-auto w-full overflow-hidden rounded-xl border border-border bg-muted",
            // 세로로 긴 스토리도 작은 화면에서 버튼이 밀려나지 않도록 높이 기준으로 줄인다.
            format === "story"
              ? "max-w-[min(200px,calc(42dvh*9/16))] sm:max-w-[min(230px,calc(48dvh*9/16))]"
              : "max-w-[min(280px,calc(42dvh*4/5))] sm:max-w-[min(320px,calc(48dvh*4/5))]",
          )}
          style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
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
              : file && format === "story"
                ? "공유하기 → Instagram 에서 '스토리'를 고르세요."
                : "")}
        </p>
      </DialogContent>
    </Dialog>
  );
}
