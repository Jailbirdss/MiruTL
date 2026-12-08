"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useI18n } from "@/lib/i18n";
import { CustomSelect, type SelectGroup, type SelectOption } from "@/components/ui/custom-select";
import { ChevronDown, Type } from "lucide-react";

interface AdvancedOptionsProps {
  fontStyle: string;
  onChangeFontStyle: (style: string) => void;
}

export const AdvancedOptions: React.FC<AdvancedOptionsProps> = ({
  fontStyle,
  onChangeFontStyle,
}) => {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);

  const fontGroups: (SelectOption | SelectGroup)[] = [
    {
      value: "auto",
      label: t.fonts.defaultOption,
      sublabel: t.fonts.explanationAuto,
    },
    {
      label: t.fonts.groupDialog,
      options: [
        {
          value: "AnimeAce",
          label: "Anime Ace",
          sublabel: "bold, general dialogue",
          fontFamily: "'Anime Ace', sans-serif",
        },
        {
          value: "ComicNeue",
          label: "Comic Neue",
          sublabel: "friendly & clear",
          fontFamily: "'Comic Neue', sans-serif",
        },
        {
          value: "Kalam",
          label: "Kalam Bold",
          sublabel: "comic print style (bold)",
          fontFamily: "'Kalam', sans-serif",
        },
        {
          value: "KalamRegular",
          label: "Kalam Regular",
          sublabel: "light handwritten",
          fontFamily: "'Kalam', sans-serif",
        },
      ],
    },
    {
      label: t.fonts.groupShout,
      options: [
        {
          value: "Bangers",
          label: "Bangers",
          sublabel: "shouts & shounen",
          fontFamily: "'Bangers', cursive",
        },
        {
          value: "Anton",
          label: "Anton",
          sublabel: "bold title effect",
          fontFamily: "'Anton', sans-serif",
        },
        {
          value: "CinzelDecorative",
          label: "Cinzel Decorative",
          sublabel: "magic & action effect",
          fontFamily: "'Cinzel Decorative', serif",
        },
      ],
    },
    {
      label: t.fonts.groupClean,
      options: [
        {
          value: "Cinzel",
          label: "Cinzel Bold",
          sublabel: "neat & elegant",
          fontFamily: "'Cinzel', serif",
        },
        {
          value: "EBGaramond",
          label: "EB Garamond",
          sublabel: "italic, narrative",
          fontFamily: "'EB Garamond', serif",
        },
        {
          value: "Caveat",
          label: "Caveat",
          sublabel: "smooth handwriting",
          fontFamily: "'Caveat', cursive",
        },
      ],
    },
  ];

  return (
    <div className="w-full border border-[var(--border)] rounded-[14px] bg-[var(--surface)] overflow-hidden transition-all shadow-sm">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[var(--surface-muted)] transition-colors focus:outline-none"
      >
        <span className="text-[13px] font-semibold text-[var(--fg-muted)] flex items-center space-x-2">
          <Type className="w-4 h-4 text-[var(--accent-600)]" />
          <span>{t.home.labelAdvancedOptions}</span>
        </span>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <ChevronDown className="w-4 h-4 text-[var(--fg-subtle)]" />
        </motion.div>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-2 border-t border-[var(--border)] space-y-3 bg-[var(--surface-muted)]/30">
              <div>
                <label className="text-[12px] font-semibold text-[var(--fg)] block mb-1.5">
                  {t.home.labelFontFamily}
                </label>
                <CustomSelect
                  options={fontGroups}
                  value={fontStyle}
                  onChange={onChangeFontStyle}
                  showSamplePreview={fontStyle !== "auto"}
                  sampleText={t.fonts.sampleText}
                  hintText={fontStyle === "auto" ? t.fonts.explanationAuto : undefined}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
