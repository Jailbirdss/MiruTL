"use client";

import React from "react";
import { useI18n } from "@/lib/i18n";
import { STAGE_ORDER } from "@/lib/stages";
import { Check, Loader2, AlertTriangle, Search, BookOpen, Languages, Eraser, PenTool } from "lucide-react";

interface StageStepperProps {
  currentStageIndex: number; // 0..4
  subProgressText?: string;
  isFailed?: boolean;
  paused?: boolean;
  completedStages: number;
}

export const StageStepper: React.FC<StageStepperProps> = ({
  currentStageIndex,
  subProgressText,
  isFailed = false,
  paused = false,
  completedStages,
}) => {
  const { t, lang } = useI18n();

  const isEn = lang === "en";

  const getStageIcon = (stageKey: string) => {
    switch (stageKey) {
      case "detect": return Search;
      case "ocr": return BookOpen;
      case "translate": return Languages;
      case "inpaint": return Eraser;
      case "render": return PenTool;
      default: return Search;
    }
  };

  const getStageName = (stageKey: string) => {
    switch (stageKey) {
      case "detect": return isEn ? "Detecting speech bubbles" : "Mendeteksi balon percakapan";
      case "ocr": return isEn ? "Reading comic text" : "Membaca tulisan komik";
      case "translate": return isEn ? "Translating language" : "Menerjemahkan bahasa";
      case "inpaint": return isEn ? "Cleaning old text" : "Membersihkan teks lama";
      case "render": return isEn ? "Typesetting translation" : "Menata teks hasil terjemahan";
      default: return stageKey;
    }
  };

  return (
    <div className="w-full bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)] rounded-[24px] p-6 shadow-sm relative font-sans space-y-3">
      {STAGE_ORDER.map((stageKey, idx) => {
        const IconComp = getStageIcon(stageKey);
        const stageLabel = getStageName(stageKey);
        const isDone = idx < completedStages;
        const isActive = idx === currentStageIndex && !isFailed && !isDone;
        const isPending = idx > currentStageIndex && !isDone;
        const isCurrentFailed = idx === currentStageIndex && isFailed && !isDone;

        return (
          <div key={stageKey} className="relative flex items-center z-10">
            {/* Vertical Connector Line */}
            {idx < STAGE_ORDER.length - 1 && (
              <div
                className={`absolute left-[31px] top-[30px] bottom-[-22px] w-[2px] -z-10 transition-colors ${
                  isDone ? "bg-[var(--success)]" : "bg-[var(--border)]"
                }`}
              />
            )}

            {/* Stage Row */}
            <div
              className={`w-full py-2.5 px-3 rounded-[14px] flex items-center justify-between transition-all ${
                isActive
                  ? "bg-[var(--accent-50)] border border-[var(--accent-300)]/40 shadow-2xs ring-1 ring-[var(--accent-500)]/15"
                  : "bg-transparent border border-transparent"
              }`}
            >
              {/* Left Circle Icon + Label */}
              <div className="flex items-center space-x-4 min-w-0 pr-3">
                {/* Circle Icon Badge (40px x 40px) */}
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all z-10 ${
                    isDone
                      ? "bg-[var(--success-bg)] text-[var(--success)] border border-[var(--success)]/40"
                      : isActive
                      ? "bg-[var(--accent-600)] text-white shadow-md ring-4 ring-[var(--accent-600)]/20"
                      : isCurrentFailed
                      ? "bg-[var(--error)] text-white"
                      : "bg-[var(--surface-muted)] text-[var(--fg-subtle)] border border-[var(--border)]"
                  }`}
                >
                  {isDone ? (
                    <Check className="w-5 h-5 text-[var(--success)] stroke-[2.5]" />
                  ) : isActive ? (
                    <Loader2 className={`w-5 h-5 text-white ${paused ? "" : "animate-spin"}`} />
                  ) : isCurrentFailed ? (
                    <AlertTriangle className="w-5 h-5 text-white" />
                  ) : (
                    <IconComp className="w-4 h-4 text-[var(--fg-subtle)]" />
                  )}
                </div>

                {/* Stage Title */}
                <span
                  className={`text-[14.5px] transition-colors ${
                    isDone
                      ? "font-semibold text-[var(--fg)]"
                      : isActive
                      ? "font-bold text-[var(--accent-600)] dark:text-[var(--accent-500)]"
                      : isCurrentFailed
                      ? "font-semibold text-[var(--error)]"
                      : "font-normal text-[var(--fg-subtle)]"
                  }`}
                >
                  {stageLabel}
                </span>
              </div>

              {/* Right Status Badge */}
              <div className="flex-shrink-0 ml-2">
                {isDone && (
                  <span className="px-3.5 py-1 rounded-full bg-[var(--success-bg)] text-[var(--success)] border border-[var(--success)]/40 text-[12px] font-semibold">
                    {isEn ? "completed" : "selesai"}
                  </span>
                )}

                {isActive && (
                  <span className="inline-block max-w-64 break-words px-4 py-1.5 rounded-full bg-[var(--accent-600)] text-white text-[12px] font-semibold shadow-xs">
                    {subProgressText || (isEn ? "Reading comic text..." : "Membaca tulisan komik...")}
                  </span>
                )}

                {isCurrentFailed && (
                  <span className="px-3.5 py-1 rounded-full bg-[var(--error-bg)] text-[var(--error)] text-[12px] font-semibold border border-[var(--error)]/30">
                    {isEn ? "failed" : "gagal"}
                  </span>
                )}

                {isPending && (
                  <span className="text-[13px] text-[var(--fg-subtle)] font-normal px-2">
                    {isEn ? "waiting" : "menunggu"}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
