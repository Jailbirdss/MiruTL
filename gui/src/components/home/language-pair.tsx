"use client";

import React from "react";
import { useI18n } from "@/lib/i18n";
import { CustomSelect } from "@/components/ui/custom-select";
import { ArrowLeftRight, Info } from "lucide-react";

interface LanguagePairProps {
  srcLang: string;
  tgtLang: string;
  onChangeSrc: (lang: string) => void;
  onChangeTgt: (lang: string) => void;
}

export const LanguagePair: React.FC<LanguagePairProps> = ({
  srcLang,
  tgtLang,
  onChangeSrc,
  onChangeTgt,
}) => {
  const { t, lang } = useI18n();

  const isEn = lang === "en";

  const sourceLanguageOptions = [
    { value: "auto", label: isEn ? "Auto Detect" : "Deteksi otomatis" },
    { value: "ja",   label: isEn ? "Japanese"    : "Jepang" },
    { value: "ko",   label: isEn ? "Korean"      : "Korea" },
    { value: "zh",   label: isEn ? "Mandarin"    : "Mandarin" },
    { value: "en",   label: isEn ? "English"     : "Inggris" },
    { value: "id",   label: isEn ? "Indonesian"  : "Indonesia" },
  ];

  const targetLanguageOptions = [
    { value: "id",   label: isEn ? "Indonesian"  : "Indonesia" },
    { value: "en",   label: isEn ? "English"     : "Inggris" },
    { value: "ja",   label: isEn ? "Japanese"    : "Jepang" },
    { value: "ko",   label: isEn ? "Korean"      : "Korea" },
    { value: "zh",   label: isEn ? "Mandarin"    : "Mandarin" },
  ];

  const handleSwap = () => {
    if (srcLang === "auto") return;
    const temp = srcLang;
    onChangeSrc(tgtLang);
    onChangeTgt(temp);
  };

  return (
    <div className="w-full space-y-3">
      {/* Section Label + Divider */}
      <div className="flex items-center space-x-3">
        <span className="text-[13px] font-bold text-[var(--fg)]">
          {t.home.labelSectionLang}
        </span>
        <div className="flex-1 h-[1px] bg-[var(--border)]" />
      </div>

      {/* Select Controls Row */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3">
        {/* Source Language */}
        <div>
          <label className="block mb-1.5 text-[12px] font-semibold text-[var(--fg-subtle)]">
            {t.home.labelSelectSource}
          </label>
          <CustomSelect
            options={sourceLanguageOptions}
            value={srcLang}
            onChange={onChangeSrc}
          />
        </div>

        {/* Swap Button */}
        <div className="flex flex-col items-center pt-7">
          <button
            type="button"
            onClick={handleSwap}
            disabled={srcLang === "auto"}
            title={isEn ? "Swap languages" : "Tukar bahasa"}
            className="w-10 h-10 rounded-[10px] bg-[var(--surface)] hover:bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-center text-[var(--fg)] hover:text-[var(--accent-600)] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        {/* Target Language */}
        <div>
          <label className="block mb-1.5 text-[12px] font-semibold text-[var(--fg-subtle)]">
            {t.home.labelSelectTarget}
          </label>
          <CustomSelect
            options={targetLanguageOptions}
            value={tgtLang}
            onChange={onChangeTgt}
          />
        </div>
      </div>
      {srcLang === "auto" && (
        <p className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs leading-relaxed text-[var(--fg-muted)]">
          <Info className="mt-0.5 size-3.5 shrink-0 text-[var(--accent-600)]" aria-hidden="true" />
          {t.home.autoDetectHint}
        </p>
      )}
    </div>
  );
};
