"use client";

import React, { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { ImageDropzone } from "./image-dropzone";
import { LanguagePair } from "./language-pair";
import { AdvancedOptions } from "./advanced-options";
import { ArrowRight, FolderOpen } from "lucide-react";
import type { BatchResultItem } from "@/components/result/result-screen";
import type { StudioFile } from "@/lib/studio-jobs";
import { ReleasePanel } from "./release-panel";
import { TranslationHistory } from "./translation-history";

interface HomeScreenProps {
  files: StudioFile[];
  onFilesSelect: (files: StudioFile[]) => void;
  onFilesSet: (files: StudioFile[]) => void;
  onFileRemove: (index: number) => void;
  onClearAllFiles: () => void;
  srcLang: string;
  tgtLang: string;
  onChangeSrc: (lang: string) => void;
  onChangeTgt: (lang: string) => void;
  fontStyle: string;
  onChangeFontStyle: (style: string) => void;
  onSubmit: () => void;
  onOpenJob: (id: string, resume: boolean) => Promise<void>;
  isPreparing: boolean;
  onRestoreProject?: (batchResults: BatchResultItem[]) => void;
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
  onOpenJob,
  isPreparing,
  onRestoreProject,
}) => {
  const { t, lang } = useI18n();
  const [updating, setUpdating] = useState(false);
  const projectInput = useRef<HTMLInputElement>(null);
  const isEn = lang === "en";

  const restoreProject = async (file?: File) => {
    if (!file || !onRestoreProject) return;
    try {
      const data = JSON.parse(await file.text());
      if (Array.isArray(data.batchResults)) onRestoreProject(data.batchResults);
    } catch {
      // Leave the current queue intact if the selected file is not a project.
    }
  };

  const isSubmitDisabled = files.length === 0 || isPreparing || updating;

  return (
    <div data-studio-home className="studio-home min-h-[calc(100dvh-var(--app-header-height))] bg-[var(--background)] transition-colors">
      <main className="studio-workspace w-full min-w-0 max-w-[720px] justify-self-center py-8 flex flex-col items-center">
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
        <fieldset disabled={updating || isPreparing} className="w-full min-w-0 space-y-6">
          {/* Dropzone (Supports Bulk Upload) */}
          <div data-tour-anchor="import">
            <ImageDropzone
              files={files}
              onFilesSelect={onFilesSelect}
              onFilesSet={onFilesSet}
              onFileRemove={onFileRemove}
              onClearAll={onClearAllFiles}
            />
          </div>

          {/* Language Pair */}
          <div data-tour-anchor="languages">
            <LanguagePair
              srcLang={srcLang}
              tgtLang={tgtLang}
              onChangeSrc={onChangeSrc}
              onChangeTgt={onChangeTgt}
            />
          </div>

          {/* Advanced Font Options */}
          <AdvancedOptions
            fontStyle={fontStyle}
            onChangeFontStyle={onChangeFontStyle}
          />

          {/* Primary Action Button */}
          <div className="w-full pt-2 flex flex-col items-center">
            <button
              type="button"
              data-tour-anchor="translate"
              onClick={onSubmit}
              disabled={isSubmitDisabled}
              className={`w-full h-12 rounded-[10px] text-[14px] font-bold transition-all flex items-center justify-center space-x-2 cursor-pointer ${
                isSubmitDisabled
                  ? "bg-[var(--surface-muted)] text-[var(--fg-subtle)] cursor-not-allowed border border-[var(--border)]"
                  : "bg-[var(--accent-600)] hover:bg-[var(--accent-500)] active:scale-[0.99] text-white shadow-md"
              }`}
            >
              <span>
                {isPreparing
                  ? (isEn ? "Saving pages..." : "Menyimpan halaman...")
                  : (files.length > 1 ? t.home.btnPrimarySubmitBulk : t.home.btnPrimarySubmit)}
              </span>
              {!isSubmitDisabled && <ArrowRight className="w-4 h-4" />}
            </button>

            {onRestoreProject && (
              <>
                <input ref={projectInput} type="file" accept=".mirutl,.json" hidden onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  void restoreProject(file);
                }} />
                <button type="button" onClick={() => projectInput.current?.click()}
                  className="mt-3.5 inline-flex items-center space-x-1.5 text-[12px] font-semibold text-[var(--fg-muted)] hover:text-[var(--accent-600)] transition-colors py-1.5 px-3.5 rounded-[8px] border border-[var(--border)] hover:border-[var(--accent-600)]/40 bg-[var(--surface)] hover:bg-[var(--surface-muted)] shadow-2xs cursor-pointer">
                  <FolderOpen className="w-3.5 h-3.5 text-[var(--accent-600)]" />
                  <span>{t.result.btnLoadProject}</span>
                </button>
              </>
            )}

            {isSubmitDisabled && !onRestoreProject && (
              <p className="text-center text-[13px] text-[var(--fg-subtle)] mt-2">
                {t.home.helperDisabled}
              </p>
            )}
          </div>
        </fieldset>
      </main>
      <aside className="studio-release min-w-0">
        <ReleasePanel canInstall={files.length === 0 && !isPreparing} onInstalling={setUpdating} />
      </aside>
      <aside className="studio-history min-w-0">
        <fieldset disabled={updating || isPreparing} className="min-w-0">
          <TranslationHistory onOpenJob={onOpenJob} />
        </fieldset>
      </aside>
    </div>
  );
};
