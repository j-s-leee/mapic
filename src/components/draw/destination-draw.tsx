"use client";

import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { SelectableCard } from "@astryxdesign/core/SelectableCard";
import { SelectableCardGroup } from "@astryxdesign/core/SelectableCardGroup";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import {
  Dices,
  Flag,
  RotateCcw,
  Share2,
  Trophy,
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
  drawViewBounds,
  pickOne,
  type DrawRangeId,
} from "@/lib/draw/draw";
import type { CountryMap, Level1Area, RegionShape } from "@/lib/geo/types";
import type { TravelProfile } from "@/lib/travel/types";
import type { AreaFill, TravelMapHandle } from "../travel-map";
import { ResponsiveDialog } from "../responsive-dialog";
import { HomeRegionPicker } from "./home-region-picker";
import { ShareDialog } from "../share-dialog";
import { SlotText } from "./slot-text";
import { useDrawSound } from "./use-draw-sound";

/** 다시 뽑기 허용 횟수. 무제한이면 원하는 곳이 나올 때까지 돌리게 되어 결과의 무게가 사라진다. */
const REROLLS_PER_DRAW = 1;
/** 시작 전 지도 이동·후보 강조가 자리 잡는 시간 (지도 이동 650ms) */
const PREPARE_MS = 650;
/** 뽑는 중 위쪽 상태 카드가 덮는 높이 (px) */
const SPIN_CARD_INSET = 76;
/** 결과 카드가 화면 아래를 덮는 높이 (px) */
const RESULT_CARD_INSET = 300;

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
  /** 바깥(여행 기록)에서 "이 시/도의 남은 곳 뽑기"를 요청했을 때. 요청마다 새 객체. */
  level1Request: { level1: Level1Area } | null;
  /** "여기로 갈래요"로 도전을 정했을 때 */
  onAccepted: (target: RegionShape) => void;
  /** 처음부터 뽑기 설정을 연다 (공유 링크의 "나도 뽑아보기"로 들어왔을 때) */
  isInitiallyOpen?: boolean;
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
  level1Request,
  onAccepted,
  isInitiallyOpen = false,
}: DestinationDrawProps) {
  const [phase, setPhase] = useState<Phase>(
    isInitiallyOpen ? { name: "setup" } : { name: "idle" },
  );
  const [range, setRange] = useState<DrawRangeId>("daytrip");
  /** 이 시/도의 빈칸에서만 뽑는다 (시/도 완성 목표) */
  const [level1, setLevel1] = useState<Level1Area | null>(null);
  // 새 요청이 오면 그 시/도로 설정 화면을 연다 (렌더 중 이전 값과 비교하는 방식).
  const [seenRequest, setSeenRequest] = useState(level1Request);
  if (level1Request !== seenRequest) {
    setSeenRequest(level1Request);
    if (level1Request) {
      setLevel1(level1Request.level1);
      setPhase({ name: "setup" });
    }
  }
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
  const candidates = level1
    ? candidatesByRange.nationwide.filter((r) => r.parentId === level1.id)
    : candidatesByRange[effectiveRange];
  const rangeLabel = level1
    ? level1.name
    : DRAW_RANGES.find((r) => r.id === effectiveRange)!.label;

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
    // 결과 카드가 화면 아래를 가리므로, 지역이 카드 위 남는 영역 가운데에 오게 확대한다.
    schedule(650, () =>
      mapRef.current?.focusArea(target, {
        insets: { bottom: RESULT_CARD_INSET },
      }),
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
    // 근교·당일치기는 후보와 거주지가 모인 곳, 시/도는 그 시/도로 확대해서 돌린다. 전국이면 전체 지도.
    const view = level1
      ? level1.bounds
      : drawViewBounds(pool, home, effectiveRange);
    if (view)
      handle?.focusBounds(view, {
        fill: 0.92,
        maxScale: 12,
        insets: { top: SPIN_CARD_INSET },
      });
    else handle?.reset();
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
    onAccepted(target);
  };

  const busy = phase.name === "spinning" || phase.name === "result";

  return (
    <>
      {!busy && (
        <FloatingSlot placement="bottom">
          <Button
            label="다음 여행지 뽑기"
            variant="primary"
            size="lg"
            elevation="high"
            icon={<Icon icon={Dices} />}
            onClick={() => {
              setLevel1(null);
              setPhase({ name: "setup" });
            }}
          />
        </FloatingSlot>
      )}

      <ResponsiveDialog
        isOpen={phase.name === "setup"}
        onOpenChange={(open) => !open && setPhase({ name: "idle" })}
        label="다음 여행지 뽑기"
        width={480}
      >
        <VStack gap={4}>
          <DialogHeader
            title="다음 여행지 뽑기"
            subtitle="아직 사진으로 채우지 않은 빈칸 중 한 곳을 골라드려요."
            onOpenChange={(open) => !open && setPhase({ name: "idle" })}
          />

          {level1 ? (
            <Card variant="muted" padding={3}>
              <HStack gap={2} vAlign="center">
                <Icon icon={Trophy} color="accent" />
                <VStack gap={0} width="100%">
                  <Text weight="semibold">{level1.name} 완성 도전</Text>
                  <Text type="supporting" color="secondary">
                    이 시/도의 남은 빈칸에서만 뽑아요
                  </Text>
                </VStack>
                <IconButton
                  label="시/도 도전 해제"
                  tooltip="거리로 뽑기"
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={X} />}
                  onClick={() => setLevel1(null)}
                />
              </HStack>
            </Card>
          ) : (
            <HomeRegionPicker
              regions={map.regions}
              home={home}
              onChange={(next) => onUpdateProfile({ home: next })}
            />
          )}

          {!level1 && (
            <SelectableCardGroup
              label="어디까지 갈까요?"
              description="우리 집에서 지역 중심까지의 직선거리예요."
              value={effectiveRange}
              onChange={(v: string) => setRange(v as DrawRangeId)}
              controlClassName="grid! grid-cols-3 gap-2"
            >
              {DRAW_RANGES.map((r) => {
                const disabled = !home && r.maxKm !== null;
                return (
                  <SelectableCard
                    key={r.id}
                    value={r.id}
                    label={r.label}
                    isDisabled={disabled}
                    padding={3}
                  >
                    <VStack gap={0.5}>
                      <Text weight="semibold">{r.label}</Text>
                      <Text type="supporting" color="secondary">
                        {r.description}
                      </Text>
                      <Text type="supporting" color="accent" hasTabularNumbers>
                        {disabled
                          ? "거주지 필요"
                          : `빈칸 ${candidatesByRange[r.id].length}곳`}
                      </Text>
                    </VStack>
                  </SelectableCard>
                );
              })}
            </SelectableCardGroup>
          )}

          {challenge && !visitedIds.has(challenge.id) && (
            <Card variant="muted" padding={2}>
              <HStack gap={1.5} vAlign="center">
                <Icon icon={Flag} size="sm" color="secondary" />
                <Text type="supporting" color="secondary">
                  지금 도전 중: {challenge.parentName} {challenge.name} · 새로
                  뽑아 정하면 바뀌어요
                </Text>
              </HStack>
            </Card>
          )}

          <HStack gap={2} vAlign="center">
            <IconButton
              label={sound.muted ? "효과음 켜기" : "효과음 끄기"}
              tooltip={sound.muted ? "효과음 켜기" : "효과음 끄기"}
              variant="ghost"
              icon={<Icon icon={sound.muted ? VolumeX : Volume2} />}
              onClick={() => sound.setMuted(!sound.muted)}
            />
            <Button
              label={
                candidates.length === 0
                  ? "이 범위의 빈칸을 모두 채웠어요!"
                  : `빈칸 ${candidates.length}곳 중 뽑기`
              }
              variant="primary"
              size="lg"
              width="100%"
              icon={<Icon icon={Dices} />}
              isDisabled={candidates.length === 0}
              onClick={start}
            />
          </HStack>
        </VStack>
      </ResponsiveDialog>

      {phase.name === "spinning" && (
        <FloatingSlot placement="top">
          <Card padding={2} elevation="med">
            <HStack gap={3} vAlign="center" paddingInlineStart={2}>
              <Spinner size="sm" aria-label="뽑는 중" />
              <Text>
                <Text weight="semibold" hasTabularNumbers>
                  {phase.candidates.length}
                </Text>
                곳 중 고르는 중…
              </Text>
              <Button
                label="건너뛰기"
                variant="ghost"
                size="sm"
                onClick={() => land(phase.candidates, phase.target)}
              />
            </HStack>
          </Card>
        </FloatingSlot>
      )}

      {phase.name === "result" && (
        <ResultCard
          target={phase.target}
          home={home}
          rangeLabel={rangeLabel}
          rerollsLeft={phase.candidates.length > 1 ? rerollsLeft : 0}
          onAccept={() => accept(phase.target)}
          onShare={() => setSharing(true)}
          onReroll={() => {
            // 화면을 잠갔다 오는 등으로 오디오가 멈췄을 수 있어 탭할 때마다 다시 깨운다.
            sound.unlock();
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
          map={map}
          fills={fills}
          visitedCount={visitedIds.size}
          card={{
            kind: "draw",
            target: phase.target,
            candidateIds: new Set(phase.candidates.map((r) => r.id)),
            rangeLabel,
            distanceKm: home
              ? Math.round(distanceKm(home.center, phase.target.center))
              : null,
          }}
        />
      )}
    </>
  );
}

/** 지도 위에 띄우는 자리 (Astryx 에 지도 오버레이 배치 컴포넌트가 없어 직접 둔다) */
function FloatingSlot({
  placement,
  children,
}: {
  placement: "top" | "bottom";
  children: React.ReactNode;
}) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-3 z-10 flex justify-center ${
        placement === "top" ? "top-3" : "bottom-5"
      } [&>*]:pointer-events-auto`}
    >
      {children}
    </div>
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
  onAccept: () => Promise<void>;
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
      className="draw-card-enter pointer-events-auto absolute inset-x-3 bottom-4 z-10 mx-auto max-w-sm"
    >
      <Card elevation="high" padding={5}>
        <VStack gap={4}>
          <HStack gap={2} vAlign="start">
            <VStack gap={1} width="100%">
              <Text type="label" color="accent">
                다음 여행지 · {rangeLabel}
              </Text>
              <Text color="secondary">{target.parentName}</Text>
              <SlotText text={target.name} />
              <Text type="supporting" color="secondary">
                {km !== null ? `집에서 직선 약 ${km}km · ` : ""}아직 사진으로
                채우지 않은 곳
              </Text>
            </VStack>
            <IconButton
              label="닫기"
              variant="ghost"
              size="sm"
              icon={<Icon icon={X} />}
              onClick={onClose}
            />
          </HStack>
          <VStack gap={2}>
            <Button
              label="여기로 갈래요"
              variant="primary"
              size="lg"
              width="100%"
              icon={<Icon icon={Flag} />}
              clickAction={onAccept}
            />
            <HStack gap={2}>
              <Button
                label={`다시 뽑기${rerollsLeft > 0 ? ` (${rerollsLeft})` : ""}`}
                width="100%"
                icon={<Icon icon={RotateCcw} />}
                isDisabled={rerollsLeft <= 0}
                tooltip={
                  rerollsLeft <= 0 ? "다시 뽑기를 모두 썼어요" : undefined
                }
                onClick={onReroll}
              />
              <Button
                label="공유하기"
                width="100%"
                icon={<Icon icon={Share2} />}
                onClick={onShare}
              />
            </HStack>
          </VStack>
        </VStack>
      </Card>
    </div>
  );
}
