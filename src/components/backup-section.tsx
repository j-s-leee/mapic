"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Icon } from "@astryxdesign/core/Icon";
import { Text } from "@astryxdesign/core/Text";
import { useToast } from "@astryxdesign/core/Toast";
import { VStack } from "@astryxdesign/core/VStack";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { downloadBlob } from "@/lib/share/share-file";
import {
  isStandalone,
  persistState,
  type PersistState,
} from "@/lib/travel/persist";
import type { TravelState } from "@/lib/travel/use-travel";

/** 날짜가 든 백업 파일 이름 (mapic-backup-2026-12-20.zip) */
function backupFileName(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `mapic-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.zip`;
}

/**
 * 백업 저장·복원. 사진은 이 기기 브라우저에만 있으므로, 기기를 바꾸거나
 * 브라우저 데이터가 지워질 때를 대비해 파일로 옮길 수 있게 한다.
 */
export function BackupSection({
  travel,
}: {
  travel: Pick<TravelState, "exportBackup" | "importBackup" | "photos">;
}) {
  const showToast = useToast();
  const [persist, setPersist] = useState<PersistState | null>(null);
  const [standalone] = useState(isStandalone);

  useEffect(() => {
    void persistState().then(setPersist);
  }, []);

  const save = async () => {
    try {
      const blob = await travel.exportBackup();
      downloadBlob(blob, backupFileName());
      showToast({
        body: `백업 파일을 저장했어요 (${(blob.size / 1024 / 1024).toFixed(1)}MB)`,
      });
    } catch (e) {
      showToast({
        type: "error",
        body: e instanceof Error ? e.message : "백업 파일을 만들지 못했어요",
      });
    }
  };

  const restore = async (file: File) => {
    try {
      const { photos, regions } = await travel.importBackup(file);
      showToast({
        body:
          photos === 0 && regions === 0
            ? "백업에 새로 더할 사진이 없어요"
            : `백업에서 사진 ${photos}장을 가져오고 ${regions}곳을 채웠어요`,
      });
    } catch (e) {
      showToast({
        type: "error",
        body: e instanceof Error ? e.message : "백업 파일을 읽지 못했어요",
      });
    }
  };

  return (
    <VStack gap={2}>
      <Text type="label">백업</Text>
      <Text type="supporting" color="secondary">
        사진은 이 기기 브라우저에만 저장돼요. 기기를 바꾸거나 브라우저 데이터를
        지우기 전에 백업 파일로 옮겨 두세요. 복원하면 지금 기록은 그대로 두고
        없는 것만 더해요.
      </Text>
      {persist === "best-effort" && travel.photos.length > 0 && (
        <Banner
          status="warning"
          title="브라우저가 사진을 지울 수 있어요"
          description={
            standalone
              ? "저장 공간이 부족하면 지워질 수 있어요. 가끔 백업해 두세요."
              : "오래 쓰지 않으면 지워질 수 있어요. 홈 화면에 추가해 앱으로 쓰거나 백업해 두세요."
          }
        />
      )}
      <Button
        label="백업 파일 저장"
        width="100%"
        icon={<Icon icon={Download} />}
        isDisabled={travel.photos.length === 0}
        clickAction={save}
      />
      <FileInput
        label="백업에서 복원"
        isLabelHidden
        accept=".zip,application/zip"
        value={null}
        placeholder="백업 파일에서 복원"
        changeAction={async (files) => {
          const file = Array.isArray(files) ? files[0] : files;
          if (file) await restore(file);
        }}
        onChange={() => {}}
      />
    </VStack>
  );
}
