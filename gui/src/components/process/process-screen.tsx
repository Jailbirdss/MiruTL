"use client";

import React, { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { JobCard } from "./job-card";
import { StageStepper } from "./stage-stepper";
import { DetailLog, type LogEntry } from "./detail-log";
import { ErrorCard, type ErrorType } from "./error-card";
import { AlertCircle } from "lucide-react";

import { SameLangModal } from "./same-lang-modal";
import { sourceUrl, type StudioPage } from "@/lib/studio-jobs";

interface ProcessScreenProps {
  pages: StudioPage[];
  jobId: string;
  currentFileIndex: number;
  srcLang: string;
  tgtLang: string;
  elapsedSeconds: number;
  currentStageIndex: number;
  completedStages: number;
  connectionState: "connected" | "checking" | "working" | "offline";
  isCancelling: boolean;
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
  pages,
  jobId,
  currentFileIndex,
  srcLang,
  tgtLang,
  elapsedSeconds,
  currentStageIndex,
  completedStages,
  connectionState,
  isCancelling,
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

  React.useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open], [data-settings-dialog]") || showSameLangModal || isCancelling) return;
      if (isFailed) onCancelProcess();
      else setShowCancelDialog((open) => !open);
      event.preventDefault();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isFailed, isCancelling, onCancelProcess, showSameLangModal]);

  const isEn = lang === "en";
  const totalFiles = pages.length || 1;
  const currentPage = pages[currentFileIndex];
  const finished = pages.filter((page) => page.result).length;
  const pageFraction = currentPage?.result ? 0 : completedStages / 5;
  const totalBatchPercent = Math.min(100, Math.round((finished + pageFraction) * 100 / totalFiles));
  const status = isCancelling ? (isEn ? "Stopping?" : "Menghentikan?")
    : connectionState === "checking" ? (isEn ? "Checking connection?" : "Memeriksa koneksi?")
    : connectionState === "working" ? (isEn ? "Connection lost ? backend working" : "Koneksi terputus ? backend masih bekerja")
    : connectionState === "offline" ? (isEn ? "Backend offline" : "Backend tidak terhubung")
    : isFailed ? (isEn ? "Failed" : "Gagal")
    : showSameLangModal ? (isEn ? "Waiting for confirmation" : "Menunggu konfirmasi")
    : t.process.statusRunning;

  return (
    <div className="w-full min-h-[calc(100dvh-var(--app-header-height))] bg-[var(--background)] flex flex-col items-center pt-12 pb-16 px-6 relative transition-colors">
      {/* 2.5px Sticky Top Progress Bar */}
      <div role="progressbar" aria-label={isEn ? "Translation progress" : "Progres terjemahan"} aria-valuenow={totalBatchPercent} aria-valuemin={0} aria-valuemax={100} className="fixed top-[56px] left-0 right-0 h-[2.5px] bg-[var(--border)] z-20">
        <div
          className={`h-full transition-all duration-300 ease-out ${isFailed ? "bg-[var(--error)]" : "bg-[var(--accent-600)]"}`}
          style={{ width: `${totalBatchPercent}%` }}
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
                  ? `Page ${currentFileIndex + 1} of ${totalFiles} ? ${totalBatchPercent}%`
                  : `Halaman ${currentFileIndex + 1} dari ${totalFiles} ? ${totalBatchPercent}%`)
              : t.process.subtitle}
          </p>
        </div>

        {/* Job Card */}
        <JobCard
          fileName={currentPage?.name}
          archiveName={currentPage?.archive?.name}
          thumbnailUrl={currentPage ? sourceUrl(jobId, currentFileIndex) : undefined}
          status={status}
          isFailed={isFailed}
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
          completedStages={completedStages}
          subProgressText={subProgressText}
          paused={showSameLangModal || isCancelling}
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
              disabled={isCancelling}
              className="h-10 px-5 rounded-[10px] text-[13px] font-semibold text-[var(--fg-muted)] hover:text-[var(--error)] hover:bg-[var(--error-bg)]/50 transition-colors"
            >
              {t.process.btnCancel}
            </button>
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Cancel */}
      {showCancelDialog && (
        <div role="dialog" aria-modal="true" aria-label={t.process.dialogCancelTitle} className="fixed inset-0 z-50 bg-[#1C1B22]/40 backdrop-blur-[3px] flex items-center justify-center p-4">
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
        onDismiss={onCancelProcess}
      />
    </div>
  );
};
