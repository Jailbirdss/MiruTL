"use client";

import React from "react";
import { useI18n } from "@/lib/i18n";
import { AlertCircle, RefreshCw } from "lucide-react";

export type ErrorType =
  | "ocrFailed"
  | "translateFailed"
  | "apiKeyError"
  | "backendDown"
  | "noTextFound"
  | "generic";

interface ErrorCardProps {
  errorType?: ErrorType;
  customMessage?: string;
  onRetry: () => void;
  onCancel: () => void;
}

export const ErrorCard: React.FC<ErrorCardProps> = ({
  customMessage,
  onRetry,
  onCancel,
}) => {
  const { t, lang } = useI18n();

  return (
    <div className="w-full bg-[var(--error-bg)] border border-[var(--error)]/30 rounded-[14px] p-5 shadow-sm space-y-4">
      <div className="flex items-start space-x-3">
        <div className="w-8 h-8 rounded-full bg-[var(--error)]/15 flex items-center justify-center text-[var(--error)] flex-shrink-0 mt-0.5">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-1 min-w-0">
          <h3 className="text-[15px] font-semibold text-[var(--error)]">
            {t.process.errorTitle}
          </h3>
          <p className="text-[13px] text-[var(--fg)] leading-relaxed">
            {customMessage || (lang === "en"
              ? "An error occurred during translation. Make sure the backend server is running."
              : "Terjadi kesalahan saat menerjemahkan. Pastikan backend sedang berjalan.")}
          </p>
        </div>
      </div>

      {/* Buttons */}
      <div className="flex items-center space-x-3 pt-2">
        <button
          type="button"
          onClick={onRetry}
          className="h-10 px-4 rounded-[10px] bg-[var(--error)] hover:bg-[#a83e37] text-white text-[13px] font-medium transition-colors flex items-center space-x-2 shadow-sm"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t.process.btnRetryStage}</span>
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="h-10 px-4 rounded-[10px] hover:bg-[var(--surface-muted)] text-[var(--fg-muted)] text-[13px] font-medium transition-colors"
        >
          {t.process.btnCancel}
        </button>
      </div>
    </div>
  );
};
