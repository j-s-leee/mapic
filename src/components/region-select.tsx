"use client";

import { useMemo } from "react";
import type { RegionShape } from "@/lib/geo/types";
import { cn } from "@/lib/utils";

interface RegionSelectProps {
  regions: RegionShape[];
  value: string;
  onChange: (regionId: string) => void;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}

/** 시/도별로 묶은 시/군/구 선택 */
export function RegionSelect({
  regions,
  value,
  onChange,
  placeholder = "지역 선택…",
  className,
  "aria-label": ariaLabel = "지역 선택",
}: RegionSelectProps) {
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

  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "h-8 w-full rounded-md border border-border bg-background px-2 text-sm",
        className,
      )}
      aria-label={ariaLabel}
    >
      <option value="">{placeholder}</option>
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
  );
}
