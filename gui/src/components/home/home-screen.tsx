"use client";

import React from "react";
import { useI18n } from "@/lib/i18n";
import { ImageDropzone } from "./image-dropzone";
import { LanguagePair } from "./language-pair";
import { AdvancedOptions } from "./advanced-options";
import { ArrowRight, FolderOpen } from "lucide-react";

interface HomeScreenProps {
  files: File[];
  onFilesSelect: (files: File[]) => void;
  onFilesSet: (files: File[]) => void;
  onFileRemove: (index: number) => void;
  onClearAllFiles: () => void;
  srcLang: string;
  tgtLang: string;
  onChangeSrc: (lang: string) => void;
  onChangeTgt: (lang: string) => void;
  fontStyle: string;
  onChangeFontStyle: (style: string) => void;
  onSubmit: () => void;
  onRestoreProject?: (batchResults: any[]) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  files,
  onFilesSelect,
  onFilesSet,
  onFileRemove,
  onClearAllFiles,
  srcLang,
  tgtLang,
  onChangeSrc,
  onChangeTgt,
  fontStyle,
  onChangeFontStyle,
  onSubmit,
  onRestoreProject,
}) => {
  const { t } = useI18n();
  const isSubmitDisabled = files.length === 0;

  return (
    <div className="w-full min-h-[calc(100dvh-var(--app-header-height))] flex items-center justify-center p-6 bg-[var(--background)] transition-colors">
      <div className="w-full max-w-[720px] py-8 flex flex-col items-center">
        {/* Title & Subtitle */}
        <div className="text-center mb-8">
          <h1 className="text-[30px] font-bold text-[var(--fg)] tracking-[-0.02em] mb-2">
            {t.home.title}
          </h1>
          <p className="text-[15px] text-[var(--fg-muted)] leading-relaxed max-w-lg mx-auto">
            {t.home.subtitle}
          </p>
        </div>

        {/* Form Container */}
        <div className="w-full space-y-6">
          {/* Dropzone (Supports Bulk Upload) */}
          <ImageDropzone
            files={files}
            onFilesSelect={onFilesSelect}
            onFilesSet={onFilesSet}
            onFileRemove={onFileRemove}
            onClearAll={onClearAllFiles}
          />

          {/* Language Pair */}
          <LanguagePair
            srcLang={srcLang}
            tgtLang={tgtLang}
            onChangeSrc={onChangeSrc}
            onChangeTgt={onChangeTgt}
          />

          {/* Advanced Font Options */}
          <AdvancedOptions
            fontStyle={fontStyle}
            onChangeFontStyle={onChangeFontStyle}
          />

          {/* Primary Action Button */}
          <div className="w-full pt-2 flex flex-col items-center">
            <button
              type="button"
              onClick={onSubmit}
              disabled={isSubmitDisabled}
              className={`w-full h-12 rounded-[10px] text-[14px] font-bold transition-all flex items-center justify-center space-x-2 cursor-pointer ${
                isSubmitDisabled
                  ? "bg-[var(--surface-muted)] text-[var(--fg-subtle)] cursor-not-allowed border border-[var(--border)]"
                  : "bg-[var(--accent-600)] hover:bg-[var(--accent-500)] active:scale-[0.99] text-white shadow-md"
              }`}
            >
              <span>
                {files.length > 1 ? t.home.btnPrimarySubmitBulk : t.home.btnPrimarySubmit}
              </span>
              {!isSubmitDisabled && <ArrowRight className="w-4 h-4" />}
            </button>

            {onRestoreProject && (
              <button
                type="button"
                onClick={() => {
                  const input = document.createElement("input");
                  input.type = "file";
                  input.accept = ".mirutl,.json";
                  input.onchange = (e: any) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (evt) => {
                        try {
                          const data = JSON.parse(evt.target?.result as string);
                          if (data.batchResults && Array.isArray(data.batchResults)) {
                            onRestoreProject(data.batchResults);
                          }
                        } catch {
                          // Ignore invalid json
                        }
                      };
                      reader.readAsText(file);
                    }
                  };
                  input.click();
                }}
                className="mt-3.5 inline-flex items-center space-x-1.5 text-[12px] font-semibold text-[var(--fg-muted)] hover:text-[var(--accent-600)] transition-colors py-1.5 px-3.5 rounded-[8px] border border-[var(--border)] hover:border-[var(--accent-600)]/40 bg-[var(--surface)] hover:bg-[var(--surface-muted)] shadow-2xs cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--accent-600)]" />
                <span>{t.result.btnLoadProject}</span>
              </button>
            )}

            {isSubmitDisabled && !onRestoreProject && (
              <p className="text-center text-[13px] text-[var(--fg-subtle)] mt-2">
                {t.home.helperDisabled}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
