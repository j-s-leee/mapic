"use client";

import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { StackItem } from "@astryxdesign/core/Stack";
import { Icon } from "@astryxdesign/core/Icon";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { Home, LocateFixed, Pencil, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { locateRegion } from "@/lib/geo/locate";
import type { RegionShape } from "@/lib/geo/types";
import type { HomeRegion } from "@/lib/travel/types";
import { RegionSelect } from "../region-select";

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
      <Card variant="muted" padding={3}>
        <HStack gap={3} vAlign="center">
          <Icon icon={Home} color="secondary" />
          <StackItem size="fill">
            <Text maxLines={1}>
              <Text color="secondary">우리 집 · </Text>
              <Text weight="semibold">
                {home.parentName} {home.name}
              </Text>
            </Text>
          </StackItem>
          <Button
            label="변경"
            variant="ghost"
            size="sm"
            icon={<Icon icon={Pencil} />}
            onClick={() => setEditing(true)}
          />
        </HStack>
      </Card>
    );
  }

  return (
    <Card padding={3}>
      <VStack gap={2}>
        <HStack gap={1.5} vAlign="center">
          <Icon icon={Home} />
          <Text weight="semibold">어디에 사세요?</Text>
        </HStack>
        <Text type="supporting" color="secondary">
          사는 곳을 알려주시면 근교·당일치기 거리로 뽑을 수 있어요. 정확한
          위치는 저장하지 않고, 시/군/구만 이 기기에 저장해요.
        </Text>
        <Button
          label="현재 위치로 찾기"
          size="sm"
          icon={<Icon icon={LocateFixed} />}
          isLoading={locating}
          onClick={locate}
        />
        <RegionSelect
          regions={regions}
          value={home?.id ?? ""}
          onChange={(id) => void save(id, "manual")}
          label="거주지 선택"
          placeholder="직접 선택…"
          size="sm"
        />
        {error && (
          <HStack gap={1.5} vAlign="center">
            <Icon icon={TriangleAlert} size="sm" color="warning" />
            <Text type="supporting" color="secondary">
              {error}
            </Text>
          </HStack>
        )}
        {home && (
          <HStack gap={0} hAlign="end">
            <Button
              label="취소"
              variant="ghost"
              size="sm"
              onClick={() => setEditing(false)}
            />
          </HStack>
        )}
      </VStack>
    </Card>
  );
}
