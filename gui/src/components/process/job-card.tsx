"use client";

import React from "react";
import { useI18n } from "@/lib/i18n";
import { FileImage } from "lucide-react";

interface JobCardProps {
  fileName?: string;
  archiveName?: string;
  thumbnailUrl?: string;
  status: string;
  isFailed: boolean;
  srcLang: string;
  tgtLang: string;
  elapsedSeconds: number;
}

export const JobCard: React.FC<JobCardProps> = ({
  fileName,
  archiveName,
  thumbnailUrl,
  status,
  isFailed,
  srcLang,
  tgtLang,
  elapsedSeconds,
}) => {
  const { lang } = useI18n();
  const isEn = lang === "en";

  const formatTime = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const getLangName = (code: string) => {
    switch (code) {
      case "jp":
      case "ja":
        return isEn ? "Japanese" : "Jepang";
      case "ko":
        return isEn ? "Korean" : "Korea";
      case "zh":
        return isEn ? "Chinese" : "Cina";
      case "en":
        return isEn ? "English" : "Inggris";
      case "id":
        return isEn ? "Indonesian" : "Indonesia";
      default:
        return isEn ? "Auto Detect" : "Deteksi Otomatis";
    }
  };

  return (
    <div className="w-full h-20 bg-[var(--surface)] border border-[var(--border)] rounded-[14px] p-4 flex items-center justify-between shadow-sm">
      <div className="flex items-center space-x-3.5 min-w-0">
        {/* Thumbnail or Icon */}
        <div className="w-12 h-12 rounded-[10px] bg-[var(--surface-muted)] border border-[var(--border)] flex-shrink-0 overflow-hidden flex items-center justify-center">
          {thumbnailUrl ? (
            <img
              src={thumbnailUrl}
              alt="Job thumbnail"
              className="w-full h-full object-cover"
            />
          ) : (
            <FileImage className="w-5 h-5 text-[var(--fg-subtle)]" />
          )}
        </div>

        {/* Info */}
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[var(--fg)] truncate max-w-[300px]">
            {fileName || (isEn ? "Comic Panel" : "Panel Komik")}
          </p>
          {archiveName && <p className="truncate text-xs text-[var(--fg-subtle)]">{archiveName}</p>}
          <p className="text-[13px] text-[var(--fg-muted)] mt-0.5 font-medium">
            {getLangName(srcLang)} → {getLangName(tgtLang)}
          </p>
        </div>
      </div>

      {/* Right timer & badge */}
      <div className="text-right flex-shrink-0">
        <span className="text-[14px] font-mono font-medium text-[var(--fg)] tabular-nums block">
          {formatTime(elapsedSeconds)}
        </span>
        <span role="status" className={`inline-block max-w-52 mt-0.5 px-2.5 py-0.5 rounded-[6px] text-[12px] font-semibold ${isFailed ? "bg-[var(--error-bg)] text-[var(--error)]" : "bg-[var(--accent-50)] text-[var(--accent-600)]"}`}>
          {status}
        </span>
      </div>
    </div>
  );
};
