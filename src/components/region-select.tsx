"use client";

import { Selector } from "@astryxdesign/core/Selector";
import { useMemo } from "react";
import type { RegionShape } from "@/lib/geo/types";

interface RegionSelectProps {
  regions: RegionShape[];
  value: string;
  onChange: (regionId: string) => void;
  label?: string;
  isLabelHidden?: boolean;
  placeholder?: string;
  size?: "sm" | "md";
}

/** 시/도별로 묶은 시/군/구 선택. 250곳이라 검색을 함께 둔다. */
export function RegionSelect({
  regions,
  value,
  onChange,
  label = "지역 선택",
  isLabelHidden = true,
  placeholder = "지역 선택…",
  size = "md",
}: RegionSelectProps) {
  const options = useMemo(() => {
    const groups = new Map<string, RegionShape[]>();
    for (const r of regions) {
      const key = r.parentName ?? "";
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.entries()].map(([parent, list]) => ({
      type: "section" as const,
      title: parent,
      options: list
        .sort((a, b) => a.name.localeCompare(b.name, "ko"))
        .map((r) => ({ value: r.id, label: `${parent} ${r.name}` })),
    }));
  }, [regions]);

  return (
    <Selector
      label={label}
      isLabelHidden={isLabelHidden}
      placeholder={placeholder}
      options={options}
      value={value || undefined}
      onChange={(v) => v && onChange(v)}
      hasSearch
      searchPlaceholder="시/군/구 이름으로 찾기"
      emptySearchText="찾는 지역이 없어요"
      presentation="adaptive"
      size={size}
      width="100%"
    />
  );
}
