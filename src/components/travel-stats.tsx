"use client";

import { BarChart3 } from "lucide-react";
import { useMemo, useRef } from "react";
import type { Level1Area, RegionShape } from "@/lib/geo/types";
import { cn } from "@/lib/utils";

interface TravelStatsProps {
  regions: RegionShape[];
  level1: Level1Area[];
  visitedIds: Set<string>;
  photoCount: number;
  /** 시/도를 누르면 지도에서 해당 지역으로 이동 */
  onFocusLevel1: (area: Level1Area) => void;
  className?: string;
}

export function TravelStats({
  regions,
  level1,
  visitedIds,
  photoCount,
  onFocusLevel1,
  className,
}: TravelStatsProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const level1ById = useMemo(
    () => new Map(level1.map((a) => [a.id, a])),
    [level1],
  );

  const byLevel1 = useMemo(() => {
    const map = new Map<string, { name: string; total: number; visited: number }>();
    for (const r of regions) {
      const key = r.parentId ?? "";
      const entry = map.get(key) ?? { name: r.parentName ?? "", total: 0, visited: 0 };
      entry.total += 1;
      if (visitedIds.has(r.id)) entry.visited += 1;
      map.set(key, entry);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [regions, visitedIds]);

  const visited = visitedIds.size;
  const rate = regions.length ? (visited / regions.length) * 100 : 0;

  return (
    <div className={cn("flex items-center gap-4 text-sm sm:gap-6", className)}>
      <Stat label="방문 지역" value={`${visited} / ${regions.length}`} />
      <Stat label="방문율" value={`${rate.toFixed(1)}%`} />
      <Stat label="등록 사진" value={`${photoCount.toLocaleString()}장`} />
      <details ref={detailsRef} className="relative">
        <summary className="flex cursor-pointer list-none items-center gap-1 rounded-lg px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
          <BarChart3 className="size-4" />
          <span className="hidden sm:inline">지역별</span>
        </summary>
        <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-xl border border-border bg-background p-3 shadow-lg">
          <p className="mb-1.5 px-1.5 text-[11px] text-muted-foreground">
            누르면 지도에서 해당 지역으로 이동합니다
          </p>
          <ul className="space-y-0.5">
            {byLevel1.map(([id, s]) => (
              <li key={id}>
                <button
                  type="button"
                  className="w-full rounded-md px-1.5 py-1 text-left text-xs hover:bg-muted"
                  onClick={() => {
                    const area = level1ById.get(id);
                    if (area) onFocusLevel1(area);
                    detailsRef.current?.removeAttribute("open");
                  }}
                >
                  <div className="flex justify-between">
                    <span>{s.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {s.visited} / {s.total}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(s.visited / s.total) * 100}%` }}
                    />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}
