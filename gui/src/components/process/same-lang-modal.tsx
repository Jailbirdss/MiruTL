"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Type, ArrowRight, AlertCircle, Trash2, Globe, ChevronDown, Check } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface SameLangModalProps {
  isOpen: boolean;
  langCode: string;
  onConfirmTypesetting: () => void;
  onChangeTargetLanguage: (newLang?: string) => void;
  onCancelAndDelete: () => void;
  onDismiss?: () => void;
}

export const SameLangModal: React.FC<SameLangModalProps> = ({
  isOpen,
  langCode,
  onConfirmTypesetting,
  onChangeTargetLanguage,
  onCancelAndDelete,
  onDismiss,
}) => {
  const { lang } = useI18n();
  const isEn = lang === "en";
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open], [data-settings-dialog]")) return;
      event.preventDefault();
      if (isLangMenuOpen) setIsLangMenuOpen(false);
      else onDismiss?.();
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [isLangMenuOpen, isOpen, onDismiss]);

  const langOptions = [
    { code: "id", label: isEn ? "Indonesian" : "Bahasa Indonesia" },
    { code: "en", label: isEn ? "English" : "Bahasa Inggris" },
    { code: "zh", label: isEn ? "Chinese (Mandarin)" : "Bahasa Cina (Mandarin)" },
    { code: "ko", label: isEn ? "Korean" : "Bahasa Korea" },
    { code: "jp", label: isEn ? "Japanese" : "Bahasa Jepang" },
  ];

  const getLangName = (code: string): string => {
    const c = (code || "").toLowerCase();
    if (c === "ko") return isEn ? "Korean" : "Bahasa Korea";
    if (c === "jp") return isEn ? "Japanese" : "Bahasa Jepang";
    if (c === "zh") return isEn ? "Chinese" : "Bahasa Cina";
    if (c === "en") return isEn ? "English" : "Bahasa Inggris";
    if (c === "id") return isEn ? "Indonesian" : "Bahasa Indonesia";
    return code.toUpperCase();
  };

  const langName = getLangName(langCode);

  return (
    <AnimatePresence>
      {isOpen && (
        <div role="dialog" aria-modal="true" aria-label={isEn ? "Confirm same language" : "Konfirmasi bahasa yang sama"} className="fixed inset-0 z-50 bg-[#1C1B22]/65 backdrop-blur-md flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[var(--surface)] border border-[var(--border)] rounded-[22px] p-6 max-w-[480px] w-full shadow-2xl space-y-5 text-left relative overflow-visible"
          >
            {/* Header Icon & Title */}
            <div className="flex items-start space-x-3.5">
              <div className="w-10 h-10 rounded-[12px] bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0 shadow-2xs">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[16.5px] font-bold text-[var(--fg)] tracking-tight">
                  {isEn ? `Same Language Detected (${langName})` : `Bahasa Asal & Tujuan Sama (${langName})`}
                </h3>
                <p className="text-[12.5px] text-[var(--fg-muted)] leading-relaxed">
                  {isEn
                    ? `The comic text was detected as ${langName}, matching your target language. Please select how to proceed:`
                    : `Teks komik terdeteksi berbahasa ${langName}, sama dengan bahasa tujuan Anda. Silakan pilih opsi pemrosesan:`}
                </p>
              </div>
            </div>

            {/* Explanatory Info Card */}
            <div className="bg-[var(--surface-muted)] border border-[var(--border)] rounded-[14px] p-4 text-[12px] space-y-2">
              <div className="font-bold text-[var(--accent-600)] dark:text-[var(--accent-500)] flex items-center space-x-1.5 text-[12.5px]">
                <Type className="w-4 h-4 text-[var(--accent-600)]" />
                <span>{isEn ? "Typesetting & Retouching Mode" : "Mode Typesetting & Restorasi Teks"}</span>
              </div>
              <p className="text-[var(--fg-subtle)] leading-relaxed text-[12px]">
                {isEn
                  ? "Removes original handwriting or low-res text and replaces it with clean digital comic typography in the same language without consuming AI translation API credits."
                  : "Menghapus tulisan tangan asli atau teks lama, lalu menggantinya dengan penataan font komik digital yang bersih dalam bahasa yang sama tanpa memangkas kuota penerjemahan AI."}
              </p>
            </div>

            {/* Structured Symmetrical Button Grid */}
            <div className="space-y-2.5 pt-1">
              {/* Primary Action: Continue Typesetting */}
              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={onConfirmTypesetting}
                className="w-full h-11 px-4 rounded-[12px] bg-[var(--accent-600)] hover:bg-[var(--accent-700)] text-white text-[13px] font-bold shadow-md transition-all flex items-center justify-center space-x-2 cursor-pointer"
              >
                <span>{isEn ? "Continue Typesetting Mode" : "Lanjutkan Mode Typesetting"}</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>

              <div className="grid grid-cols-2 gap-2.5 relative">
                {/* Change Target Language with Inline Dropdown Menu */}
                <div className="relative">
                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
                    className="w-full h-10 px-3 rounded-[11px] bg-[var(--surface-muted)] hover:bg-[var(--border)] border border-[var(--border)] text-[var(--fg)] text-[12px] font-semibold transition-all flex items-center justify-between shadow-2xs cursor-pointer"
                  >
                    <div className="flex items-center space-x-1.5 min-w-0">
                      <Globe className="w-3.5 h-3.5 text-[var(--accent-600)] shrink-0" />
                      <span className="truncate">{isEn ? "Change Target..." : "Ganti Bahasa..."}</span>
                    </div>
                    <ChevronDown className={`w-3.5 h-3.5 text-[var(--fg-muted)] shrink-0 transition-transform ${isLangMenuOpen ? "rotate-180" : ""}`} />
                  </motion.button>

                  <AnimatePresence>
                    {isLangMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        className="absolute bottom-full left-0 mb-1.5 w-56 bg-[var(--surface)] border border-[var(--border)] rounded-[14px] shadow-2xl p-1.5 z-50 text-[12px] space-y-0.5"
                      >
                        <div className="px-2.5 py-1 text-[10px] font-bold text-[var(--fg-subtle)] uppercase tracking-wider">
                          {isEn ? "Select Target Language" : "Pilih Bahasa Tujuan"}
                        </div>
                        {langOptions.map((opt) => (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => {
                              setIsLangMenuOpen(false);
                              onChangeTargetLanguage(opt.code);
                            }}
                            className={`w-full text-left px-2.5 py-2 rounded-[8px] font-medium flex items-center justify-between transition-colors cursor-pointer ${
                              langCode === opt.code
                                ? "bg-[var(--accent-50)] dark:bg-[var(--accent-600)]/20 text-[var(--accent-600)] dark:text-[var(--accent-500)] font-bold"
                                : "hover:bg-[var(--surface-muted)] text-[var(--fg)]"
                            }`}
                          >
                            <span>{opt.label}</span>
                            {langCode === opt.code && (
                              <Check className="w-3.5 h-3.5 text-[var(--accent-600)]" />
                            )}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Cancel & Delete Upload */}
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={onCancelAndDelete}
                  className="w-full h-10 px-3 rounded-[11px] bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-600 dark:text-red-400 text-[12px] font-semibold transition-all flex items-center justify-center space-x-1.5 shadow-2xs cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isEn ? "Cancel & Delete" : "Batal & Hapus"}</span>
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
