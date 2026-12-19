"use client";

import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Dialog } from "@astryxdesign/core/Dialog";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import type { ReactNode } from "react";

/** 이 너비 이상이면 데스크톱 배치 (지도 옆 패널, 가운데 대화상자) */
export const DESKTOP_QUERY = "(min-width: 768px)";

export function useIsDesktop() {
  return useMediaQuery(DESKTOP_QUERY, true);
}

interface ResponsiveDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** 바텀시트의 접근성 이름 (대화상자는 안의 DialogHeader 가 이름이 된다) */
  label: string;
  /** 데스크톱 대화상자 너비 */
  width: number;
  maxHeight?: string;
  purpose?: "form" | "info";
  /** 모바일 시트 높이. 내용이 길어 스크롤되는 창은 tall */
  sheetHeight?: "hug" | "tall";
  children: ReactNode;
}

/**
 * 데스크톱에서는 가운데 대화상자, 모바일에서는 엄지가 닿는 바텀시트로 연다.
 * 내용(DialogHeader 포함)은 두 경우 모두 그대로 쓴다.
 */
export function ResponsiveDialog({
  isOpen,
  onOpenChange,
  label,
  width,
  maxHeight,
  purpose = "info",
  sheetHeight = "hug",
  children,
}: ResponsiveDialogProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop)
    return (
      <Dialog
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        width={width}
        maxHeight={maxHeight}
        purpose={purpose}
      >
        {children}
      </Dialog>
    );
  return (
    <BottomSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      label={label}
      purpose={purpose}
      height={sheetHeight}
      padding={4}
    >
      {children}
    </BottomSheet>
  );
}
