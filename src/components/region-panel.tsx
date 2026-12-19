"use client";

import { Check, Crop, Flag, ImagePlus, MapPin, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { MapArea } from "@/lib/geo/types";
import type { PhotoCrop } from "@/lib/travel/crop";
import { samplePhotosFor } from "@/lib/travel/samples";
import type { Photo, RegionSelection } from "@/lib/travel/types";
import type { TravelState } from "@/lib/travel/use-travel";
import { cn } from "@/lib/utils";
import { CropEditor } from "./crop-editor";
import { Button } from "./ui/button";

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
}

/** 지역 클릭 시 표시되는 사진 목록 (모바일: bottom sheet, 데스크톱: side panel) */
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
}: RegionPanelProps) {
  const samples = useMemo(() => samplePhotosFor(area.id), [area.id]);
  const [pending, setPending] = useState<string | null>(
    selection?.photoId ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"mine" | "samples">(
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

  const apply = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await onApply(pending);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="flex h-full flex-col bg-background"
      aria-label={`${area.name} 사진`}
    >
      <header className="flex items-start justify-between gap-3 border-b border-border px-5 pb-3 pt-4">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">
            {area.parentName ?? "대한민국"}
          </p>
          <h2 className="truncate text-xl font-semibold tracking-tight">
            {area.name}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {area.kind === "group" &&
              `구 ${visitedMembers} / ${area.memberIds.length} 방문 · `}
            내 사진 {photos.length}장
            {selection && (
              <span className="ml-2 inline-flex items-center gap-1 text-primary">
                <MapPin className="size-3" /> 방문
              </span>
            )}
            {isChallenge && (
              <span className="ml-2 inline-flex items-center gap-1 text-primary">
                <Flag className="size-3" /> 도전 중
              </span>
            )}
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label="닫기" onClick={onClose}>
          <X />
        </Button>
      </header>

      {editing && selection && currentUrl ? (
        <div className="min-h-0 flex-1 px-5 py-3">
          <CropEditor
            area={area}
            url={currentUrl}
            imageWidth={currentSize[0]}
            imageHeight={currentSize[1]}
            initial={selection.crop}
            saving={busy}
            onCancel={() => setEditing(false)}
            onSave={async (crop) => {
              setBusy(true);
              try {
                await onApply(selection.photoId, crop);
                setEditing(false);
              } finally {
                setBusy(false);
              }
            }}
          />
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1 px-5 pt-3">
            <TabButton active={tab === "mine"} onClick={() => setTab("mine")}>
              내 사진 {photos.length}
            </TabButton>
            <TabButton
              active={tab === "samples"}
              onClick={() => setTab("samples")}
            >
              샘플 사진
            </TabButton>
            <div className="flex-1" />
            <Button variant="outline" size="sm" onClick={onUpload}>
              <ImagePlus /> 사진 추가
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
            {area.kind === "group" && !selection && (
              <p className="mb-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                줌 아웃 했을 때 {area.name} 전체에 보일 사진을 고르세요.
                지정하지 않으면 가장 최근에 지정한 구의 사진이 보입니다.
              </p>
            )}
            {tab === "mine" && photos.length === 0 ? (
              <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-6 text-center">
                <p className="text-sm text-muted-foreground">
                  아직 {area.name}에서 찍은 사진이 없어요.
                </p>
                <Button size="sm" onClick={onUpload}>
                  <ImagePlus /> 사진 업로드
                </Button>
              </div>
            ) : (
              <ul className="grid grid-cols-3 gap-2">
                {visible.map((p) => {
                  const url = imageUrl(p.id);
                  const isPending = pending === p.id;
                  const isCurrent = selection?.photoId === p.id;
                  return (
                    <li key={p.id} className="group relative">
                      <button
                        type="button"
                        onClick={() => setPending(p.id)}
                        onDoubleClick={() => void onApply(p.id)}
                        className={cn(
                          "relative block aspect-square w-full overflow-hidden rounded-lg bg-muted outline-none ring-offset-2 ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring",
                          isPending && "ring-[3px] ring-primary",
                        )}
                        aria-pressed={isPending}
                        aria-label={`${p.fileName}${isCurrent ? " (대표 사진)" : ""}`}
                      >
                        {url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={url}
                            alt=""
                            className="h-full w-full object-cover transition group-hover:scale-[1.03]"
                            draggable={false}
                          />
                        )}
                        {isPending && (
                          <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground shadow">
                            <Check className="size-4" />
                          </span>
                        )}
                        {isCurrent && (
                          <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white">
                            대표
                          </span>
                        )}
                      </button>
                      {!p.sample && (
                        <button
                          type="button"
                          className="absolute bottom-1.5 right-1.5 hidden rounded-full bg-black/60 p-1 text-white hover:bg-destructive group-hover:block focus-visible:block"
                          aria-label="사진 삭제"
                          onClick={() => {
                            if (confirm("이 사진을 삭제할까요?"))
                              void deletePhoto(p.id);
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <footer className="flex gap-2 border-t border-border px-5 py-3">
            {selection && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onClear();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                해제
              </Button>
            )}
            {selection && !dirty && (
              <Button
                variant="outline"
                className="flex-1"
                disabled={busy || !currentUrl}
                onClick={() => setEditing(true)}
              >
                <Crop /> 위치 조정
              </Button>
            )}
            {(dirty || !selection) && (
              <Button
                className="flex-1"
                disabled={!dirty || busy}
                onClick={apply}
              >
                지도에 적용
              </Button>
            )}
          </footer>
        </>
      )}
    </section>
  );
}

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full px-3 py-1.5 text-sm transition-colors",
        active
          ? "bg-foreground text-background"
          : "text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
