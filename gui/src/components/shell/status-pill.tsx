"use client";

import React from "react";
import { useI18n } from "@/lib/i18n";

interface StatusPillProps {
  isChecking: boolean;
  isConnected: boolean;
  onRetry: () => void;
}

export const StatusPill: React.FC<StatusPillProps> = ({
  isChecking,
}) => {
  const { t } = useI18n();

  if (isChecking) {
    return (
      <div className="h-[28px] px-2.5 rounded-[6px] bg-[var(--surface-muted)] flex items-center space-x-2 text-[13px] text-[var(--fg-muted)] font-medium border border-[var(--border)]">
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--fg-subtle)] animate-pulse" />
        <span>{t.header.statusChecking}</span>
      </div>
    );
  }

  return null;
};
