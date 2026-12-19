"use client";

import {
  Dices,
  Flag,
  RotateCcw,
  Share2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  buildSpin,
  distanceKm,
  drawCandidates,
  DRAW_RANGES,
  pickOne,
  type DrawRangeId,
} from "@/lib/draw/draw";
import type { CountryMap, RegionShape } from "@/lib/geo/types";
import type { TravelProfile } from "@/lib/travel/types";
import { cn } from "@/lib/utils";
import type { AreaFill, TravelMapHandle } from "../travel-map";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { HomeRegionPicker } from "./home-region-picker";
import { ShareDialog } from "./share-dialog";
import { SlotText } from "./slot-text";
import { useDrawSound } from "./use-draw-sound";

/** 다시 뽑기 허용 횟수. 무제한이면 원하는 곳이 나올 때까지 돌리게 되어 결과의 무게가 사라진다. */
const REROLLS_PER_DRAW = 1;
/** 시작 전 줌 아웃·후보 강조가 자리 잡는 시간 */
const PREPARE_MS = 500;

type Phase =
  | { name: "idle" }
  | { name: "setup" }
  | { name: "spinning"; candidates: RegionShape[]; target: RegionShape }
  | { name: "result"; candidates: RegionShape[]; target: RegionShape };

interface DestinationDrawProps {
  map: CountryMap;
  mapRef: RefObject<TravelMapHandle | null>;
  visitedIds: Set<string>;
  /** 지도에 채워진 대표 사진. 결과 이미지에도 똑같이 그린다. */
  fills: Map<string, AreaFill>;
  profile: TravelProfile;
  onUpdateProfile: (patch: Partial<TravelProfile>) => Promise<void>;
  /** 뽑기 연출이 시작되거나 끝날 때 (다른 지도 위 UI 를 숨기는 데 쓴다) */
  onActiveChange: (active: boolean) => void;
}

/**
 * 다음 여행지 뽑기.
 * 가보지 않은 빈칸 사이를 빛이 돌다가 감속하며 한 곳에 멈추고, 그 지역으로 확대한 뒤
 * 슬롯처럼 이름이 드러나는 결과 카드를 보여준다.
 */
export function DestinationDraw({
  map,
  mapRef,
  visitedIds,
  fills,
  profile,
  onUpdateProfile,
  onActiveChange,
}: DestinationDrawProps) {
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [range, setRange] = useState<DrawRangeId>("daytrip");
  const [rerollsLeft, setRerollsLeft] = useState(REROLLS_PER_DRAW);
  const [sharing, setSharing] = useState(false);
  const timers = useRef<number[]>([]);
  const sound = useDrawSound();

  const regionById = useMemo(
    () => new Map(map.regions.map((r) => [r.id, r])),
    [map.regions],
  );
  const home = profile.home
    ? (regionById.get(profile.home.regionId) ?? null)
    : null;
  const challenge = profile.challenge
    ? (regionById.get(profile.challenge.regionId) ?? null)
    : null;
  // 거주지가 없으면 거리 범위를 쓸 수 없으므로 전국으로 뽑는다.
  const effectiveRange: DrawRangeId = home ? range : "nationwide";

  const candidatesByRange = useMemo(() => {
    const result = {} as Record<DrawRangeId, RegionShape[]>;
    for (const r of DRAW_RANGES)
      result[r.id] = drawCandidates(map.regions, {
        visitedIds,
        home,
        range: r.id,
      });
    return result;
  }, [map.regions, visitedIds, home]);
  const candidates = candidatesByRange[effectiveRange];

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);
  useEffect(() => clearTimers, [clearTimers]);

  const schedule = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  const land = (pool: RegionShape[], target: RegionShape) => {
    clearTimers();
    mapRef.current?.draw.land(target.id);
    sound.land();
    // 결과 카드가 화면 아래를 가리므로, 지역이 화면 위쪽에 오도록 아래로 여백을 두고 확대한다.
    const [[x0, y0], [x1, y1]] = target.bounds;
    schedule(650, () =>
      mapRef.current?.focusBounds([
        [x0, y0],
        [x1, y1 + (y1 - y0) * 0.9],
      ]),
    );
    schedule(900, () => setPhase({ name: "result", candidates: pool, target }));
  };

  const spin = (pool: RegionShape[]) => {
    if (pool.length === 0) return;
    const target = pickOne(pool);
    clearTimers();
    setPhase({ name: "spinning", candidates: pool, target });
    onActiveChange(true);
    const handle = mapRef.current;
    handle?.reset();
    handle?.draw.start(pool.map((r) => r.id));

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      land(pool, target);
      return;
    }
    const frames = buildSpin(
      pool.map((r) => ({ id: r.id, centroid: r.centroid })),
      target.id,
    );
    let at = PREPARE_MS;
    for (const frame of frames.slice(0, -1)) {
      schedule(at, () => {
        mapRef.current?.draw.light(frame.id);
        sound.tick();
      });
      at += frame.holdMs;
    }
    schedule(at, () => land(pool, target));
  };

  const start = () => {
    sound.unlock();
    setRerollsLeft(REROLLS_PER_DRAW);
    spin(candidates);
  };

  const close = () => {
    clearTimers();
    mapRef.current?.draw.end();
    setSharing(false);
    setPhase({ name: "idle" });
    onActiveChange(false);
  };

  const accept = async (target: RegionShape) => {
    await onUpdateProfile({
      challenge: {
        regionId: target.id,
        range: effectiveRange,
        drawnAt: new Date().toISOString(),
      },
    });
    close();
  };

  const busy = phase.name === "spinning" || phase.name === "result";

  return (
    <>
      {!busy && (
        <Button
          className="absolute bottom-5 left-1/2 z-10 h-12 -translate-x-1/2 rounded-full px-6 text-base shadow-lg shadow-primary/30"
          onClick={() => setPhase({ name: "setup" })}
        >
          <Dices className="size-5!" /> 다음 여행지 뽑기
        </Button>
      )}

      <Dialog
        open={phase.name === "setup"}
        onOpenChange={(open) => !open && setPhase({ name: "idle" })}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>다음 여행지 뽑기</DialogTitle>
            <DialogDescription>
              아직 사진으로 채우지 않은 빈칸 중 한 곳을 골라드려요.
            </DialogDescription>
          </DialogHeader>

          <HomeRegionPicker
            regions={map.regions}
            home={home}
            onChange={(next) => onUpdateProfile({ home: next })}
          />

          <div className="space-y-2">
            <p className="text-sm font-medium">어디까지 갈까요?</p>
            <div
              className="grid grid-cols-3 gap-2"
              role="radiogroup"
              aria-label="거리 범위"
            >
              {DRAW_RANGES.map((r) => {
                const disabled = !home && r.maxKm !== null;
                const active = effectiveRange === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    onClick={() => setRange(r.id)}
                    className={cn(
                      "rounded-xl border px-2 py-2.5 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                      active
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border hover:bg-muted",
                    )}
                  >
                    <span className="block text-sm font-semibold">
                      {r.label}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {r.description}
                    </span>
                    <span className="mt-1 block text-[11px] tabular-nums text-primary">
                      {disabled
                        ? "거주지 필요"
                        : `빈칸 ${candidatesByRange[r.id].length}곳`}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-muted-foreground">
              거리는 지역 중심 사이의 직선거리 기준이에요.
            </p>
          </div>

          {challenge && !visitedIds.has(challenge.id) && (
            <p className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
              <Flag className="size-3.5 text-primary" />
              지금 도전 중: {challenge.parentName} {challenge.name} · 새로 뽑아
              정하면 바뀌어요
            </p>
          )}

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label={sound.muted ? "효과음 켜기" : "효과음 끄기"}
              onClick={() => sound.setMuted(!sound.muted)}
            >
              {sound.muted ? <VolumeX /> : <Volume2 />}
            </Button>
            <Button
              className="h-11 flex-1 text-base"
              disabled={candidates.length === 0}
              onClick={start}
            >
              <Dices className="size-5!" />
              {candidates.length === 0
                ? "이 범위의 빈칸을 모두 채웠어요!"
                : `빈칸 ${candidates.length}곳 중 뽑기`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {phase.name === "spinning" && (
        <div className="absolute inset-x-0 top-3 z-10 mx-auto flex w-fit items-center gap-3 rounded-full bg-background/95 py-1.5 pl-4 pr-1.5 text-sm shadow-lg ring-1 ring-border backdrop-blur">
          <Dices className="size-4 animate-spin text-primary [animation-duration:1.2s]" />
          <span>
            빈칸 <b className="tabular-nums">{phase.candidates.length}</b>곳
            중에서 고르는 중…
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => land(phase.candidates, phase.target)}
          >
            건너뛰기
          </Button>
        </div>
      )}

      {phase.name === "result" && (
        <ResultCard
          target={phase.target}
          home={home}
          rangeLabel={DRAW_RANGES.find((r) => r.id === effectiveRange)!.label}
          rerollsLeft={phase.candidates.length > 1 ? rerollsLeft : 0}
          onAccept={() => void accept(phase.target)}
          onShare={() => setSharing(true)}
          onReroll={() => {
            setRerollsLeft((n) => n - 1);
            spin(phase.candidates.filter((r) => r.id !== phase.target.id));
          }}
          onClose={close}
        />
      )}

      {phase.name === "result" && (
        <ShareDialog
          open={sharing}
          onOpenChange={setSharing}
          input={{
            map,
            fills,
            target: phase.target,
            candidateIds: new Set(phase.candidates.map((r) => r.id)),
            rangeLabel: DRAW_RANGES.find((r) => r.id === effectiveRange)!
              .label,
            visitedCount: visitedIds.size,
          }}
          distanceKm={
            home
              ? Math.round(distanceKm(home.center, phase.target.center))
              : null
          }
        />
      )}
    </>
  );
}

function ResultCard({
  target,
  home,
  rangeLabel,
  rerollsLeft,
  onAccept,
  onShare,
  onReroll,
  onClose,
}: {
  target: RegionShape;
  home: RegionShape | null;
  rangeLabel: string;
  rerollsLeft: number;
  onAccept: () => void;
  onShare: () => void;
  onReroll: () => void;
  onClose: () => void;
}) {
  const km = home ? Math.round(distanceKm(home.center, target.center)) : null;
  return (
    <div
      key={target.id}
      role="dialog"
      aria-label="뽑기 결과"
      className="draw-card-enter absolute inset-x-3 bottom-4 z-10 mx-auto max-w-sm rounded-2xl border border-border bg-background p-5 shadow-2xl"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="닫기"
        className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" />
      </button>
      <p className="text-xs font-medium text-primary">
        다음 여행지 · {rangeLabel}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{target.parentName}</p>
      <SlotText
        text={target.name}
        className="block text-3xl font-bold tracking-tight"
      />
      <p className="mt-1 text-sm text-muted-foreground">
        {km !== null ? `집에서 직선 약 ${km}km · ` : ""}아직 사진으로 채우지
        않은 곳
      </p>
      <div className="mt-4 flex gap-2">
        <Button
          variant="outline"
          disabled={rerollsLeft <= 0}
          onClick={onReroll}
          title={rerollsLeft <= 0 ? "다시 뽑기를 모두 썼어요" : undefined}
        >
          <RotateCcw /> 다시 뽑기 {rerollsLeft > 0 ? `(${rerollsLeft})` : ""}
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="shrink-0"
          aria-label="결과 이미지 공유"
          title="결과 이미지 저장·공유"
          onClick={onShare}
        >
          <Share2 />
        </Button>
        <Button className="flex-1" onClick={onAccept}>
          <Flag /> 여기로 갈래요
        </Button>
      </div>
    </div>
  );
}
