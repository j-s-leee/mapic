"use client";

import { Home, Loader2, LocateFixed, Pencil } from "lucide-react";
import { useState } from "react";
import { locateRegion } from "@/lib/geo/locate";
import type { RegionShape } from "@/lib/geo/types";
import type { HomeRegion } from "@/lib/travel/types";
import { RegionSelect } from "../region-select";
import { Button } from "../ui/button";

interface HomeRegionPickerProps {
  regions: RegionShape[];
  home: RegionShape | null;
  onChange: (home: HomeRegion) => Promise<void>;
}

/**
 * 거주지(시/군/구) 설정.
 * 현재 위치는 지역을 찾는 데만 한 번 쓰고 좌표는 저장하지 않는다.
 */
export function HomeRegionPicker({
  regions,
  home,
  onChange,
}: HomeRegionPickerProps) {
  const [editing, setEditing] = useState(!home);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (regionId: string, source: HomeRegion["source"]) => {
    await onChange({ regionId, source, updatedAt: new Date().toISOString() });
    setEditing(false);
    setError(null);
  };

  const locate = () => {
    if (!window.isSecureContext) {
      // 위치 정보는 HTTPS(또는 localhost)에서만 쓸 수 있다.
      // 개발 중 휴대폰에서 http://192.168.x.x 로 접속한 경우가 여기에 해당한다.
      setError(
        "위치 확인은 HTTPS 연결에서만 할 수 있어요. 직접 선택해 주세요.",
      );
      return;
    }
    if (!navigator.geolocation) {
      setError(
        "이 브라우저에서는 위치를 확인할 수 없어요. 직접 선택해 주세요.",
      );
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        // 정밀한 좌표는 필요 없으므로 지역 판정 후 바로 버린다.
        const region = locateRegion(regions, coords.longitude, coords.latitude);
        setLocating(false);
        if (region) await save(region.id, "gps");
        else setError("현재 위치가 지도 범위 밖이에요. 직접 선택해 주세요.");
      },
      () => {
        setLocating(false);
        setError("위치 권한이 없어요. 직접 선택해 주세요.");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
    );
  };

  if (home && !editing) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-muted px-3 py-2.5">
        <Home className="size-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 text-sm">
          <span className="text-muted-foreground">우리 집 · </span>
          <span className="font-medium">
            {home.parentName} {home.name}
          </span>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
          <Pencil /> 변경
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Home className="size-4 text-primary" /> 어디에 사세요?
      </p>
      <p className="text-xs text-muted-foreground">
        사는 곳을 알려주시면 근교·당일치기 거리로 뽑을 수 있어요. 정확한 위치는
        저장하지 않고, 시/군/구만 이 기기에 저장해요.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="outline"
          size="sm"
          onClick={locate}
          disabled={locating}
        >
          {locating ? <Loader2 className="animate-spin" /> : <LocateFixed />}
          현재 위치로 찾기
        </Button>
        <RegionSelect
          regions={regions}
          value={home?.id ?? ""}
          onChange={(id) => id && void save(id, "manual")}
          placeholder="직접 선택…"
          aria-label="거주지 선택"
          className="sm:flex-1"
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {home && (
        <button
          type="button"
          className="text-xs text-muted-foreground underline-offset-2 hover:underline"
          onClick={() => setEditing(false)}
        >
          취소
        </button>
      )}
    </div>
  );
}
