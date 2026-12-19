"use client";

import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Icon } from "@astryxdesign/core/Icon";
import { Share2, Trophy } from "lucide-react";
import type { Level1Progress } from "@/lib/travel/progress";
import { ResponsiveDialog } from "./responsive-dialog";

/** 시/도 하나를 모두 채웠을 때 축하와 트로피 공유 */
export function Level1Celebration({
  progress,
  onClose,
  onShare,
}: {
  progress: Level1Progress | null;
  onClose: () => void;
  onShare: (progress: Level1Progress) => void;
}) {
  return (
    <ResponsiveDialog
      isOpen={progress !== null}
      onOpenChange={(open) => !open && onClose()}
      label="시/도 완성"
      width={380}
    >
      {progress && (
        <EmptyState
          icon={<Icon icon={Trophy} size="lg" color="accent" />}
          title={`${progress.name} 완성!`}
          description={`${progress.total}곳을 모두 내 사진으로 채웠어요. 트로피를 받았어요.`}
          actions={
            <>
              <Button
                label="트로피 공유"
                variant="primary"
                icon={<Icon icon={Share2} />}
                onClick={() => onShare(progress)}
              />
              <Button label="닫기" onClick={onClose} />
            </>
          }
        />
      )}
    </ResponsiveDialog>
  );
}
