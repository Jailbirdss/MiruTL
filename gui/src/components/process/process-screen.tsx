"use client";

import React, { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { JobCard } from "./job-card";
import { StageStepper } from "./stage-stepper";
import { DetailLog, type LogEntry } from "./detail-log";
import { ErrorCard, type ErrorType } from "./error-card";
import { AlertCircle } from "lucide-react";

import { SameLangModal } from "./same-lang-modal";

interface ProcessScreenProps {
  files: File[];
  currentFileIndex: number;
  srcLang: string;
  tgtLang: string;
  elapsedSeconds: number;
  currentStageIndex: number;
  subProgressText?: string;
  logs: LogEntry[];
  isFailed: boolean;
  errorType?: ErrorType;
  errorMessage?: string;
  onRetryStage: () => void;
  onCancelProcess: () => void;
  showSameLangModal?: boolean;
  onConfirmSameLangTypesetting?: () => void;
  onChangeTargetLanguage?: (newLang?: string) => void;
  onCancelAndDeleteUpload?: () => void;
}

export const ProcessScreen: React.FC<ProcessScreenProps> = ({
  files,
  currentFileIndex,
  srcLang,
  tgtLang,
  elapsedSeconds,
  currentStageIndex,
  subProgressText,
  logs,
  isFailed,
  errorType,
  errorMessage,
  onRetryStage,
  onCancelProcess,
  showSameLangModal = false,
  onConfirmSameLangTypesetting,
  onChangeTargetLanguage,
  onCancelAndDeleteUpload,
}) => {
  const { t, lang } = useI18n();
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(isFailed);

  React.useEffect(() => {
    if (isFailed) setIsLogOpen(true);
  }, [isFailed]);

  const totalFiles = files.length || 1;
  const currentFile = files[currentFileIndex] || null;

  const stagePercent = ((currentStageIndex + 1) / 5) * 100;
  const totalBatchPercent = Math.min(
    100,
    Math.round(((currentFileIndex + stagePercent / 100) / totalFiles) * 100)
  );

  const isEn = lang === "en";

  return (
    <div className="w-full min-h-[calc(100dvh-var(--app-header-height))] bg-[var(--background)] flex flex-col items-center pt-12 pb-16 px-6 relative transition-colors">
      {/* 2.5px Sticky Top Progress Bar */}
      <div className="fixed top-[56px] left-0 right-0 h-[2.5px] bg-[var(--border)] z-20">
        <div
          className="h-full bg-[var(--accent-600)] transition-all duration-300 ease-out shadow-sm"
          style={{ width: `${isFailed ? totalBatchPercent : Math.max(5, totalBatchPercent)}%` }}
        />
      </div>

      <div className="w-full max-w-[640px] space-y-6">
        {/* Screen Title & Subtitle */}
        <div className="text-center">
          <h1 className="text-[22px] font-bold text-[var(--fg)] tracking-tight mb-1">
            {t.process.title}
          </h1>
          <p className="text-[14px] text-[var(--fg-muted)]">
            {totalFiles > 1
              ? (isEn
                  ? `Processing Page ${currentFileIndex + 1} of ${totalFiles} Comics`
                  : `Memproses Halaman ${currentFileIndex + 1} dari ${totalFiles} Komik`)
              : t.process.subtitle}
          </p>
        </div>

        {/* Job Card */}
        <JobCard
          file={currentFile}
          srcLang={srcLang}
          tgtLang={tgtLang}
          elapsedSeconds={elapsedSeconds}
        />

        {/* Error Card (if failed) */}
        {isFailed && (
          <ErrorCard
            errorType={errorType}
            customMessage={errorMessage}
            onRetry={onRetryStage}
            onCancel={onCancelProcess}
          />
        )}

        {/* Vertical Stepper */}
        <StageStepper
          currentStageIndex={currentStageIndex}
          subProgressText={subProgressText}
          isFailed={isFailed}
        />

        {/* Collapsible Detail Log */}
        <DetailLog
          logs={logs}
          isOpen={isLogOpen}
          onToggle={() => setIsLogOpen(!isLogOpen)}
        />

        {/* Cancel Button */}
        {!isFailed && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setShowCancelDialog(true)}
              className="h-10 px-5 rounded-[10px] text-[13px] font-semibold text-[var(--fg-muted)] hover:text-[var(--error)] hover:bg-[var(--error-bg)]/50 transition-colors"
            >
              {t.process.btnCancel}
            </button>
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Cancel */}
      {showCancelDialog && (
        <div className="fixed inset-0 z-50 bg-[#1C1B22]/40 backdrop-blur-[3px] flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[16px] p-6 max-w-[400px] w-full shadow-2xl space-y-4 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-full bg-[var(--error-bg)] flex items-center justify-center text-[var(--error)]">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h3 className="text-[16px] font-semibold text-[var(--fg)]">
                {t.process.dialogCancelTitle}
              </h3>
            </div>
            <p className="text-[13px] text-[var(--fg-subtle)] leading-relaxed">
              {t.process.dialogCancelBody}
            </p>
            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCancelDialog(false)}
                className="h-9 px-3.5 rounded-[8px] text-[13px] font-medium text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
              >
                {t.process.dialogCancelKeep}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCancelDialog(false);
                  onCancelProcess();
                }}
                className="h-9 px-4 rounded-[8px] bg-[var(--error)] hover:bg-[#a83e37] text-white text-[13px] font-semibold shadow-sm"
              >
                {t.process.dialogCancelConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Same Language Confirmation Modal */}
      <SameLangModal
        isOpen={showSameLangModal}
        langCode={tgtLang}
        onConfirmTypesetting={() => onConfirmSameLangTypesetting?.()}
        onChangeTargetLanguage={(newLang) => onChangeTargetLanguage?.(newLang)}
        onCancelAndDelete={() => onCancelAndDeleteUpload?.()}
      />
    </div>
  );
};
