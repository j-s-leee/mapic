"use client";

import { ImagePlus, Loader2, LocateFixed, MapPinOff, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { locateRegion } from "@/lib/geo/locate";
import type { RegionShape } from "@/lib/geo/types";
import { processPhoto, type ProcessedPhoto } from "@/lib/photos/process";
import type { NewPhoto } from "@/lib/travel/types";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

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
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const grouped = useMemo(() => {
    const groups = new Map<string, RegionShape[]>();
    for (const r of regions) {
      const key = r.parentName ?? "";
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    for (const list of groups.values())
      list.sort((a, b) => a.name.localeCompare(b.name, "ko"));
    return [...groups.entries()];
  }, [regions]);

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

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const incoming = [...files].map<Draft>((f) => ({
      key: crypto.randomUUID(),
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
  const canSubmit = ready.length > 0 && !processing && !missingRegion && !saving;

  const submit = async () => {
    setSaving(true);
    try {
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
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>사진 등록</DialogTitle>
          <DialogDescription>
            GPS 정보가 있는 사진은 지역이 자동으로 지정됩니다. GPS 가 없으면 지역을
            직접 선택하세요.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void addFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {drafts.length === 0 ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void addFiles(e.dataTransfer.files);
            }}
            className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            <ImagePlus className="size-8" />
            <span className="text-sm">클릭하거나 사진을 끌어다 놓으세요</span>
          </button>
        ) : (
          <ul className="-mx-2 flex min-h-0 flex-col gap-2 overflow-y-auto px-2">
            {drafts.map((d) => {
              const region = regionById.get(d.regionId);
              return (
                <li
                  key={d.key}
                  className="flex items-center gap-3 rounded-xl border border-border p-2"
                >
                  <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">
                    {d.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.previewUrl} alt="" className="h-full w-full object-cover" />
                    ) : d.status === "processing" ? (
                      <Loader2 className="size-5 animate-spin text-muted-foreground" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-sm font-medium">{d.fileName}</p>
                    {d.status === "error" ? (
                      <p className="text-xs text-destructive">{d.error}</p>
                    ) : d.status === "processing" ? (
                      <p className="text-xs text-muted-foreground">EXIF 분석 중…</p>
                    ) : d.regionSource === "gps" ? (
                      <p className="flex items-center gap-1 text-xs text-primary">
                        <LocateFixed className="size-3" /> GPS 로 자동 지정:{" "}
                        {region?.parentName} {region?.name}
                      </p>
                    ) : (
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPinOff className="size-3" /> GPS 없음 · 지역을 선택하세요
                      </p>
                    )}
                    {d.status === "ready" && (
                      <select
                        value={d.regionId}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((x) =>
                              x.key === d.key
                                ? { ...x, regionId: e.target.value, regionSource: "manual" }
                                : x,
                            ),
                          )
                        }
                        className="h-8 w-full rounded-md border border-border bg-background px-2 text-sm"
                        aria-label="지역 선택"
                      >
                        <option value="">지역 선택…</option>
                        {grouped.map(([parent, list]) => (
                          <optgroup key={parent} label={parent}>
                            {list.map((r) => (
                              <option key={r.id} value={r.id}>
                                {parent} {r.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="목록에서 제거"
                    onClick={() => remove(d.key)}
                  >
                    <X />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex items-center gap-2">
          {drafts.length > 0 && (
            <Button variant="outline" onClick={() => inputRef.current?.click()}>
              <ImagePlus /> 더 추가
            </Button>
          )}
          <div className="flex-1" />
          <Button disabled={!canSubmit} onClick={submit}>
            {saving && <Loader2 className="animate-spin" />}
            {ready.length > 0 ? `${ready.length}장 등록` : "등록"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
