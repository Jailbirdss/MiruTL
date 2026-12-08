import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useI18n } from "@/lib/i18n";
import type { BubbleItem } from "./bubble-overlay";
import { ListFilter, Edit3, Check, RefreshCw, Trash2, RotateCcw, Ban, Image as ImageIcon, Sparkles, ChevronDown, Palette, Plus } from "lucide-react";

interface TranslationListProps {
  bubbles: BubbleItem[];
  selectedBubbleId: number | null;
  onSelectBubble: (id: number | null) => void;
  onSaveEditedBubble: (
    id: number,
    newText: string,
    newFontSize?: number,
    fontFamily?: string,
    isBold?: boolean,
    isItalic?: boolean,
    offset_x?: number,
    offset_y?: number,
    textColor?: string,
    strokeColor?: string,
    rotation?: number
  ) => void;
  onReinpaintBubble?: (id: number) => void;
  onAddBubble?: () => void;
  isReRendering?: boolean;
}

const COLOR_PRESETS_TEXT = [
  { name: "Black", color: "#000000" },
  { name: "White", color: "#ffffff" },
  { name: "Red", color: "#e11d48" },
  { name: "Blue", color: "#2563eb" },
  { name: "Amber", color: "#d97706" },
  { name: "Green", color: "#16a34a" },
];

const COLOR_PRESETS_STROKE = [
  { name: "White", color: "#ffffff" },
  { name: "Black", color: "#000000" },
  { name: "None", color: "transparent" },
  { name: "Red", color: "#e11d48" },
];

const FONT_OPTIONS = [
  { label: "Anime Ace", value: "fonts/AnimeAce.ttf" },
  { label: "Comic Neue", value: "fonts/ComicNeue-Bold.ttf" },
  { label: "Bangers", value: "fonts/Bangers-Regular.ttf" },
  { label: "Kalam Bold", value: "fonts/Kalam-Bold.ttf" },
  { label: "Kalam Reg.", value: "fonts/Kalam-Regular.ttf" },
  { label: "Anton", value: "fonts/Anton-Regular.ttf" },
  { label: "Caveat", value: "fonts/Caveat-Bold.ttf" },
  { label: "Cinzel", value: "fonts/Cinzel-Bold.ttf" },
  { label: "Cinzel Dec.", value: "fonts/CinzelDecorative-Bold.ttf" },
  { label: "Garamond", value: "fonts/EBGaramond-Bold.ttf" },
  { label: "Arial", value: "C:/Windows/Fonts/arial.ttf" },
  { label: "Impact", value: "C:/Windows/Fonts/impact.ttf" },
  { label: "Malgun (KR)", value: "C:/Windows/Fonts/malgun.ttf" },
  { label: "Gothic (JP)", value: "C:/Windows/Fonts/msgothic.ttc" },
  { label: "YaHei (ZH)", value: "C:/Windows/Fonts/msyh.ttc" },
];

const CustomFontDropdown: React.FC<{
  value?: string;
  bubbleText?: string;
  onChange: (val: string | undefined) => void;
}> = ({ value, bubbleText, onChange }) => {
  const [open, setOpen] = React.useState(false);
  const [dynamicOptions, setDynamicOptions] = React.useState(FONT_OPTIONS);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  React.useEffect(() => {
    const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000";
    fetch(`${BACKEND_URL}/api/fonts/list`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.fonts && Array.isArray(data.fonts)) {
          const customItems = data.fonts
            .filter((f: any) => f.is_custom)
            .map((f: any) => ({ label: `⭐ ${f.name}`, value: `fonts/${f.file}` }));

          // Combine standard options + custom items
          setDynamicOptions([...customItems, ...FONT_OPTIONS]);
        }
      })
      .catch(() => {});
  }, [open]);

  const getActiveFontLabel = (): string => {
    if (value) {
      const match = dynamicOptions.find((f) => f.value === value || f.value === `fonts/${value}` || f.label.includes(value));
      if (match) return match.label;
    }
    if (bubbleText) {
      if (/[\uac00-\ud7af]/.test(bubbleText)) return "Malgun (KR)";
      if (/[\u4e00-\u9fff]/.test(bubbleText)) return "YaHei (ZH)";
      if (/[\u3040-\u30ff]/.test(bubbleText)) return "Gothic (JP)";
    }
    return "Anime Ace";
  };

  const activeLabel = getActiveFontLabel();

  return (
    <div className="relative inline-block" ref={ref}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        className="h-6 pl-2 pr-1.5 text-[10px] rounded-[6px] bg-[var(--surface)] border border-[var(--border)] text-[var(--fg)] font-semibold hover:border-[var(--accent-600)] transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
      >
        <span className="truncate max-w-[76px]">{activeLabel}</span>
        <ChevronDown className="w-3 h-3 text-[var(--fg-subtle)] flex-shrink-0" />
      </button>

      {open && (
        <div className="absolute right-0 bottom-full mb-1 w-[140px] max-h-[190px] overflow-y-auto bg-[var(--surface)] border border-[var(--border)] rounded-[8px] shadow-2xl z-50 py-1 text-[10.5px] font-medium transition-all animate-in fade-in zoom-in-95">
          {dynamicOptions.map((f) => {
            const isSelected = value === f.value || (!value && activeLabel === f.label);
            return (
              <div
                key={f.value}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(f.value);
                  setOpen(false);
                }}
                className={`px-2.5 py-1 cursor-pointer transition-colors flex items-center justify-between ${
                  isSelected
                    ? "bg-[var(--accent-50)] text-[var(--accent-600)] font-bold"
                    : "hover:bg-[var(--surface-muted)] text-[var(--fg)]"
                }`}
              >
                <span className="truncate">{f.label}</span>
                {isSelected && <Check className="w-3 h-3 text-[var(--accent-600)] flex-shrink-0" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface ActionTooltipProps {
  label: string;
  children: React.ReactNode;
  align?: "center" | "right" | "left";
}

const ActionTooltip: React.FC<ActionTooltipProps> = ({ label, children, align = "center" }) => {
  const alignClasses =
    align === "right"
      ? "right-0 translate-x-0"
      : align === "left"
      ? "left-0 translate-x-0"
      : "left-1/2 -translate-x-1/2";

  const arrowAlignClasses =
    align === "right"
      ? "right-3 translate-x-0"
      : align === "left"
      ? "left-3 translate-x-0"
      : "left-1/2 -translate-x-1/2";

  return (
    <div className="relative group/tooltip inline-flex items-center">
      {children}
      <div
        className={`pointer-events-none absolute bottom-full mb-2 px-2.5 py-1.5 bg-[#f0f4f9]/95 dark:bg-[#1e232a]/95 text-[#1e293b] dark:text-[#f1f5f9] text-[11px] font-semibold rounded-[8px] border border-[#cbd5e1]/80 dark:border-[#334155]/80 shadow-[0_4px_16px_rgba(0,0,0,0.12)] backdrop-blur-md whitespace-nowrap text-center leading-tight opacity-0 scale-95 group-hover/tooltip:opacity-100 group-hover/tooltip:scale-100 transition-all duration-150 z-[60] ${alignClasses}`}
      >
        {label}
        <div className={`absolute top-full -mt-1 border-4 border-transparent border-t-[#f0f4f9]/95 dark:border-t-[#1e232a]/95 ${arrowAlignClasses}`} />
      </div>
    </div>
  );
};

export const TranslationList: React.FC<TranslationListProps> = ({
  bubbles,
  selectedBubbleId,
  onSelectBubble,
  onSaveEditedBubble,
  onReinpaintBubble,
  onAddBubble,
  isReRendering = false,
}) => {
  const { t, lang } = useI18n();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [originalTexts, setOriginalTexts] = useState<Record<number, string>>({});
  const [activeSubTabs, setActiveSubTabs] = useState<Record<number, "font" | "color" | "actions">>({});
  const [stepPx, setStepPx] = useState<number>(6);
  const [fontStepPx, setFontStepPx] = useState<number>(2);

  const getSubTab = (id: number): "font" | "color" | "actions" => activeSubTabs[id] || "font";
  const setSubTab = (id: number, tab: "font" | "color" | "actions") => {
    setActiveSubTabs((prev) => ({ ...prev, [id]: tab }));
  };

  const isEn = lang === "en";

  const colorTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleDebouncedColorChange = (
    b: BubbleItem,
    newTextColor?: string,
    newStrokeColor?: string
  ) => {
    if (colorTimerRef.current) clearTimeout(colorTimerRef.current);
    colorTimerRef.current = setTimeout(() => {
      onSaveEditedBubble(
        b.id,
        b.text_translated,
        b.fontSize,
        b.fontFamily,
        b.isBold,
        b.isItalic,
        b.offset_x,
        b.offset_y,
        newTextColor !== undefined ? newTextColor : b.textColor,
        newStrokeColor !== undefined ? newStrokeColor : b.strokeColor
      );
    }, 400);
  };

  useEffect(() => {
    setOriginalTexts((prev) => {
      const next = { ...prev };
      bubbles.forEach((b) => {
        if (
          b.text_translated &&
          b.text_translated.trim() !== "" &&
          b.text_translated !== "__ORIGINAL__" &&
          !(b.id in next)
        ) {
          next[b.id] = b.text_translated;
        }
      });
      return next;
    });
  }, [bubbles]);

  const handleStartEdit = (b: BubbleItem) => {
    setEditingId(b.id);
    setEditText(b.text_translated === "__ORIGINAL__" ? "" : b.text_translated);
  };

  const handleSaveEdit = (b: BubbleItem) => {
    onSaveEditedBubble(b.id, editText, b.fontSize, b.fontFamily, b.isBold, b.isItalic);
    setEditingId(null);
  };

  if (!bubbles || bubbles.length === 0) {
    return (
      <div className="p-6 text-center text-[var(--fg-subtle)] text-[13px]">
        {isEn ? "No speech bubbles found." : "Belum ada balon percakapan."}
      </div>
    );
  }

  return (
    <div className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-[16px] p-4 shadow-sm space-y-3">
      {/* Title Header */}
      <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
        <div className="flex items-center space-x-2">
          <ListFilter className="w-4 h-4 text-[var(--accent-600)]" />
          <h3 className="text-[13px] font-semibold text-[var(--fg)]">
            {t.result.panelTranslationList} ({bubbles ? bubbles.length : 0})
          </h3>
        </div>

        <div className="flex items-center space-x-2">
          {onAddBubble && (
            <button
              type="button"
              onClick={onAddBubble}
              className="h-7 px-2.5 flex items-center space-x-1 text-[12px] font-semibold bg-[var(--accent-600)] hover:bg-[var(--accent-500)] text-white rounded-[7px] transition-all cursor-pointer active:scale-95 shadow-xs"
              title="Tambah Balon Percakapan Manual"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? "Add" : "Tambah"}</span>
            </button>
          )}

          {isReRendering && (
            <div className="flex items-center space-x-1 text-[11px] text-[var(--accent-600)] font-medium animate-pulse">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span className="hidden sm:inline">{isEn ? "Updating..." : "Merekam..."}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bubble Cards List */}
      <div className="space-y-2.5 pt-1">
        {bubbles.map((b) => {
          const isSelected = selectedBubbleId === b.id;
          const isEditing = editingId === b.id;
          const isSymbolOnly =
            !!b.text_ocr &&
            b.text_ocr.replace(/[\s\.\…\ー\-\!\?\,\;\:\~\〰\〜\～\・\。\、\「\」\（\）\【\】\¨\ˆ\*\#\$\%\&\+\=\<\>\|\\\/]/g, "").length === 0;
          const isCleared = (!b.text_translated || b.text_translated.trim() === "") && !isSymbolOnly;
          const isOriginal = b.text_translated === "__ORIGINAL__";

          return (
            <motion.div
              key={b.id}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => onSelectBubble(isSelected ? null : b.id)}
              onMouseEnter={() => onSelectBubble(b.id)}
              onMouseLeave={() => onSelectBubble(null)}
              className={`p-3 rounded-[10px] border transition-colors ${
                isSelected
                  ? "bg-[var(--accent-50)] dark:bg-[var(--accent-100)]/10 border-[var(--accent-600)] shadow-sm ring-1 ring-[var(--accent-500)]/20"
                  : "bg-[var(--surface-muted)]/50 border-[var(--border)] hover:border-[var(--accent-400)]/40"
              }`}
            >
              {/* Header row: Bubble # and Quick Actions */}
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-[4px] bg-[var(--accent-600)] text-white">
                  {isEn ? `Bubble #${b.id + 1}` : `Balon #${b.id + 1}`}
                </span>

                <div className="flex items-center space-x-1">
                  {!isCleared && !isOriginal ? (
                    <>
                      {/* Clear text button */}
                      <div className="relative group/btn">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSaveEditedBubble(b.id, "", b.fontSize, b.fontFamily, b.isBold, b.isItalic);
                          }}
                          className="p-1.5 rounded-[6px] text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-all flex items-center justify-center border border-transparent hover:border-rose-500/20"
                          aria-label={isEn ? "Clear text" : "Kosongkan teks"}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 opacity-0 group-hover/btn:opacity-100 transition-all duration-150 pointer-events-none z-50 whitespace-nowrap bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[10.5px] font-medium px-2 py-0.5 rounded-[5px] shadow-lg border border-slate-700/50 dark:border-slate-300">
                          {isEn ? "Clear text (Inpaint clean bubble)" : "Kosongkan teks (Balon bersih di-inpaint)"}
                        </div>
                      </div>

                      {/* Restore original bubble button */}
                      <div className="relative group/btn">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSaveEditedBubble(b.id, "__ORIGINAL__", b.fontSize, b.fontFamily, b.isBold, b.isItalic);
                          }}
                          className="p-1.5 rounded-[6px] text-slate-400 hover:text-amber-500 hover:bg-amber-500/10 transition-all flex items-center justify-center border border-transparent hover:border-amber-500/20"
                          aria-label={isEn ? "Restore original bubble" : "Kembalikan balon asli"}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                        </button>
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 opacity-0 group-hover/btn:opacity-100 transition-all duration-150 pointer-events-none z-50 whitespace-nowrap bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[10.5px] font-medium px-2 py-0.5 rounded-[5px] shadow-lg border border-slate-700/50 dark:border-slate-300">
                          {isEn ? "Restore original comic bubble" : "Kembalikan ke balon komik asli"}
                        </div>
                      </div>
                    </>
                  ) : (
                    /* Restore translation button */
                    <div className="relative group/btn">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const restored = originalTexts[b.id] || "";
                          onSaveEditedBubble(b.id, restored, b.fontSize, b.fontFamily, b.isBold, b.isItalic);
                        }}
                        className="h-6 px-2 rounded-[6px] bg-[var(--surface-muted)] hover:bg-[var(--accent-50)] text-[var(--accent-600)] text-[10px] font-bold transition-all border border-[var(--border)] flex items-center space-x-1"
                        aria-label={isEn ? "Restore translation" : "Pulihkan terjemahan"}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isEn ? "Restore" : "Pulihkan"}</span>
                      </button>
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 opacity-0 group-hover/btn:opacity-100 transition-all duration-150 pointer-events-none z-50 whitespace-nowrap bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[10.5px] font-medium px-2 py-0.5 rounded-[5px] shadow-lg border border-slate-700/50 dark:border-slate-300">
                        {isEn ? "Restore translation text" : "Pulihkan teks terjemahan"}
                      </div>
                    </div>
                  )}

                  {!isEditing ? (
                    /* Edit button */
                    <div className="relative group/btn">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartEdit(b);
                        }}
                        className="p-1.5 rounded-[6px] text-slate-400 hover:text-[var(--accent-600)] hover:bg-[var(--accent-50)] transition-all flex items-center justify-center border border-transparent hover:border-[var(--accent-600)]/20"
                        aria-label={isEn ? "Edit translation" : "Edit terjemahan"}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 opacity-0 group-hover/btn:opacity-100 transition-all duration-150 pointer-events-none z-50 whitespace-nowrap bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[10.5px] font-medium px-2 py-0.5 rounded-[5px] shadow-lg border border-slate-700/50 dark:border-slate-300">
                        {isEn ? "Edit this translation" : "Edit teks terjemahan ini"}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSaveEdit(b);
                      }}
                      className="h-6 px-2.5 rounded-[6px] bg-[var(--success)] text-white text-[11px] font-semibold flex items-center space-x-1 shadow-xs"
                    >
                      <Check className="w-3 h-3" />
                      <span>{isEn ? "Save" : "Simpan"}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Original Japanese/Korean OCR text */}
              <p className="text-[12px] text-[var(--fg-subtle)] italic mb-1">
                &quot;{b.text_ocr}&quot;
              </p>

              {/* Translated Text or Edit Textarea */}
              {!isEditing ? (
                isSymbolOnly && (!b.text_translated || b.text_translated.trim() === "" || b.text_translated === b.text_ocr) ? (
                  <div className="text-[11.5px] font-medium text-[var(--accent-600)] dark:text-[var(--accent-500)] italic bg-[var(--accent-500)]/10 px-2 py-1 rounded-[6px] border border-[var(--accent-500)]/20 inline-flex items-center space-x-1.5 mt-0.5">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent-600)] dark:text-[var(--accent-500)] flex-shrink-0" />
                    <span>{isEn ? "Symbol / sound effect (Untranslated)" : "Simbol / efek suara komik (Tidak diterjemahkan)"}</span>
                  </div>
                ) : isCleared ? (
                  <div className="text-[11.5px] font-medium text-rose-500 dark:text-rose-400 italic bg-rose-500/10 px-2 py-1 rounded-[6px] border border-rose-500/20 inline-flex items-center space-x-1.5 mt-0.5">
                    <Ban className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 flex-shrink-0" />
                    <span>{isEn ? "Translation removed (Inpainted clean)" : "Terjemahan dihapus (Balon di-inpaint)"}</span>
                  </div>
                ) : isOriginal ? (
                  <div className="text-[11.5px] font-medium text-amber-500 dark:text-amber-400 italic bg-amber-500/10 px-2 py-1 rounded-[6px] border border-amber-500/20 inline-flex items-center space-x-1.5 mt-0.5">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 flex-shrink-0" />
                    <span>{isEn ? "Restored to original comic bubble" : "Balon dikembalikan ke komik asli"}</span>
                  </div>
                ) : (
                  <p className="text-[13px] font-semibold text-[var(--fg)] leading-snug">
                    &quot;{b.text_translated}&quot;
                  </p>
                )
              ) : (
                <div onClick={(e) => e.stopPropagation()}>
                  <textarea
                    rows={2}
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    className="w-full p-2 text-[13px] rounded-[6px] bg-[var(--surface)] border border-[var(--accent-600)] text-[var(--fg)] font-medium focus:outline-none"
                  />
                </div>
              )}

              {/* Sub-Drawer Navigation Header with Sliding Active Pill */}
              <div
                className="flex items-center space-x-1 mt-2 pt-2 border-t border-[var(--border)]/60 text-[10.5px]"
                onClick={(e) => e.stopPropagation()}
              >
                {(["font", "color", "actions"] as const).map((tabKey) => {
                  const isActive = getSubTab(b.id) === tabKey;
                  const label =
                    tabKey === "font"
                      ? t.result.subTabFont
                      : tabKey === "color"
                      ? t.result.subTabPosColor
                      : t.result.subTabInpaint;

                  return (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setSubTab(b.id, tabKey)}
                      className={`relative px-2.5 py-1 rounded-[5px] font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? "text-white"
                          : "text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId={`subTabPill_${b.id}`}
                          className="absolute inset-0 bg-[var(--accent-600)] rounded-[5px] shadow-2xs z-0"
                          transition={{ type: "spring", stiffness: 450, damping: 30 }}
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-Drawer Content Body */}
              <div onClick={(e) => e.stopPropagation()} className="mt-2 text-[11px]">
                {/* TAB 1: TEKS & FONT */}
                {getSubTab(b.id) === "font" && (
                  <div className="space-y-2 text-[10.5px]">
                    {/* Row 1: Font Size Controls */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-1.5 text-[var(--fg-subtle)] font-medium">
                        <span>{isEn ? "Size:" : "Ukuran:"}</span>
                        <div className="flex items-center space-x-0.5 bg-[var(--surface)] border border-[var(--border)] rounded-[6px] p-0.5 shadow-xs">
                          <ActionTooltip label={isEn ? `Decrease font size (-${fontStepPx}px)` : `Kecilkan font (-${fontStepPx}px)`}>
                            <button
                              type="button"
                              onClick={() => {
                                const getInitialFontSize = (item: BubbleItem) => {
                                  if (item.fontSize !== undefined && item.fontSize !== null && item.fontSize >= 0) return item.fontSize;
                                  if (item.bbox && item.bbox.length === 4) {
                                    const h = item.bbox[3] - item.bbox[1];
                                    return Math.max(6, Math.min(28, Math.round(h / 5)));
                                  }
                                  return 14;
                                };
                                const currentSz = getInitialFontSize(b);
                                const newSz = Math.max(0, currentSz - fontStepPx);
                                onSaveEditedBubble(b.id, b.text_translated, newSz, b.fontFamily, b.isBold, b.isItalic, b.offset_x, b.offset_y, b.textColor, b.strokeColor);
                              }}
                              className="w-5 h-5 flex items-center justify-center text-[11px] font-bold text-[var(--fg-muted)] hover:text-[var(--accent-600)] hover:bg-[var(--surface-muted)] rounded transition-all cursor-pointer"
                            >
                              -
                            </button>
                          </ActionTooltip>
                          <span className="text-[10px] font-mono px-1 font-bold text-[var(--accent-600)] min-w-[28px] text-center">
                            {b.fontSize !== undefined && b.fontSize !== null ? `${b.fontSize}px` : "Auto"}
                          </span>
                          <ActionTooltip label={isEn ? `Increase font size (+${fontStepPx}px)` : `Besarkan font (+${fontStepPx}px)`}>
                            <button
                              type="button"
                              onClick={() => {
                                const getInitialFontSize = (item: BubbleItem) => {
                                  if (item.fontSize !== undefined && item.fontSize !== null && item.fontSize >= 0) return item.fontSize;
                                  if (item.bbox && item.bbox.length === 4) {
                                    const h = item.bbox[3] - item.bbox[1];
                                    return Math.max(6, Math.min(28, Math.round(h / 5)));
                                  }
                                  return 14;
                                };
                                const currentSz = getInitialFontSize(b);
                                const newSz = Math.min(72, currentSz + fontStepPx);
                                onSaveEditedBubble(b.id, b.text_translated, newSz, b.fontFamily, b.isBold, b.isItalic, b.offset_x, b.offset_y, b.textColor, b.strokeColor);
                              }}
                              className="w-5 h-5 flex items-center justify-center text-[11px] font-bold text-[var(--fg-muted)] hover:text-[var(--accent-600)] hover:bg-[var(--surface-muted)] rounded transition-all cursor-pointer"
                            >
                              +
                            </button>
                          </ActionTooltip>
                        </div>

                        {/* Font Step Input */}
                        <div className="flex items-center space-x-1 pl-0.5">
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={fontStepPx}
                            onChange={(e) => setFontStepPx(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                            className="w-8 h-5 text-center text-[10px] font-bold rounded-[4px] bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--accent-600)] focus:outline-none focus:border-[var(--accent-600)] shadow-2xs px-0.5 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            title={isEn ? "Font size step (px)" : "Step ukuran font (px)"}
                          />
                          <span className="text-[10px] text-[var(--fg-subtle)] font-mono">px</span>
                        </div>
                      </div>

                      {b.fontSize !== undefined && b.fontSize !== null ? (
                        <ActionTooltip label={isEn ? "Reset font size to auto" : "Reset ukuran font ke otomatis"} align="right">
                          <button
                            type="button"
                            onClick={() => onSaveEditedBubble(b.id, b.text_translated, undefined, b.fontFamily, b.isBold, b.isItalic, b.offset_x, b.offset_y, b.textColor, b.strokeColor)}
                            className="text-[10px] text-[var(--accent-600)] hover:underline font-semibold cursor-pointer"
                          >
                            Reset (Auto)
                          </button>
                        </ActionTooltip>
                      ) : (
                        <span className="text-[10px] text-[var(--fg-subtle)] opacity-50 font-mono">Auto</span>
                      )}
                    </div>

                    {/* Row 2: Font Style & Family */}
                    <div className="flex items-center justify-between pt-0.5">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-[var(--fg-subtle)] font-medium">{isEn ? "Style:" : "Gaya:"}</span>
                        <ActionTooltip label={isEn ? "Bold text (Ctrl+B)" : "Tebalkan teks (Bold)"}>
                          <button
                            type="button"
                            onClick={() => {
                              onSaveEditedBubble(b.id, b.text_translated, b.fontSize, b.fontFamily, !b.isBold, b.isItalic, b.offset_x, b.offset_y, b.textColor, b.strokeColor);
                            }}
                            className={`w-6 h-6 rounded-[6px] text-[11px] font-bold transition-all border flex items-center justify-center cursor-pointer ${
                              b.isBold
                                ? "bg-[var(--accent-600)] text-white border-[var(--accent-600)] shadow-xs scale-105"
                                : "bg-[var(--surface)] border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                            }`}
                          >
                            B
                          </button>
                        </ActionTooltip>

                        <ActionTooltip label={isEn ? "Italic text (Ctrl+I)" : "Miringkan teks (Italic)"}>
                          <button
                            type="button"
                            onClick={() => {
                              onSaveEditedBubble(b.id, b.text_translated, b.fontSize, b.fontFamily, b.isBold, !b.isItalic, b.offset_x, b.offset_y, b.textColor, b.strokeColor);
                            }}
                            className={`w-6 h-6 rounded-[6px] text-[11px] italic font-serif font-bold transition-all border flex items-center justify-center cursor-pointer ${
                              b.isItalic
                                ? "bg-[var(--accent-600)] text-white border-[var(--accent-600)] shadow-xs scale-105"
                                : "bg-[var(--surface)] border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--accent-600)] hover:bg-[var(--surface-muted)]"
                            }`}
                          >
                            I
                          </button>
                        </ActionTooltip>
                      </div>

                      <CustomFontDropdown
                        value={b.fontFamily}
                        bubbleText={b.text_translated || b.text_ocr}
                        onChange={(newFont) => {
                          onSaveEditedBubble(b.id, b.text_translated, b.fontSize, newFont, b.isBold, b.isItalic, b.offset_x, b.offset_y, b.textColor, b.strokeColor);
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* TAB 2: POSISI & WARNA */}
                {getSubTab(b.id) === "color" && (
                  <div className="space-y-2">
                    {/* Position Nudge Row */}
                    <div className="flex items-center justify-between text-[10.5px]">
                      <div className="flex items-center space-x-1.5 text-[var(--fg-subtle)] font-medium">
                        <span>{isEn ? "Pos:" : "Posisi:"}</span>
                        <div className="flex items-center space-x-0.5 bg-[var(--surface)] border border-[var(--border)] rounded-[6px] p-0.5 shadow-xs">
                          <ActionTooltip label={isEn ? `Nudge Left (-${stepPx}px)` : `Geser Kiri (-${stepPx}px)`}>
                            <button
                              type="button"
                              onClick={() => onSaveEditedBubble(b.id, b.text_translated, b.fontSize, b.fontFamily, b.isBold, b.isItalic, (b.offset_x ?? 0) - stepPx, b.offset_y ?? 0, b.textColor, b.strokeColor)}
                              className="w-5 h-5 flex items-center justify-center text-[11px] font-bold text-[var(--fg-muted)] hover:text-[var(--accent-600)] hover:bg-[var(--surface-muted)] rounded transition-all cursor-pointer"
                            >
                              ←
                            </button>
                          </ActionTooltip>
                          <ActionTooltip label={isEn ? `Nudge Right (+${stepPx}px)` : `Geser Kanan (+${stepPx}px)`}>
                            <button
                              type="button"
                              onClick={() => onSaveEditedBubble(b.id, b.text_translated, b.fontSize, b.fontFamily, b.isBold, b.isItalic, (b.offset_x ?? 0) + stepPx, b.offset_y ?? 0, b.textColor, b.strokeColor)}
                              className="w-5 h-5 flex items-center justify-center text-[11px] font-bold text-[var(--fg-muted)] hover:text-[var(--accent-600)] hover:bg-[var(--surface-muted)] rounded transition-all cursor-pointer"
                            >
                              →
                            </button>
                          </ActionTooltip>
                          <ActionTooltip label={isEn ? `Nudge Up (-${stepPx}px)` : `Geser Atas (-${stepPx}px)`}>
                            <button
                              type="button"
                              onClick={() => onSaveEditedBubble(b.id, b.text_translated, b.fontSize, b.fontFamily, b.isBold, b.isItalic, b.offset_x ?? 0, (b.offset_y ?? 0) - stepPx, b.textColor, b.strokeColor)}
                              className="w-5 h-5 flex items-center justify-center text-[11px] font-bold text-[var(--fg-muted)] hover:text-[var(--accent-600)] hover:bg-[var(--surface-muted)] rounded transition-all cursor-pointer"
                            >
                              ↑
                            </button>
                          </ActionTooltip>
                          <ActionTooltip label={isEn ? `Nudge Down (+${stepPx}px)` : `Geser Bawah (+${stepPx}px)`}>
                            <button
                              type="button"
                              onClick={() => onSaveEditedBubble(b.id, b.text_translated, b.fontSize, b.fontFamily, b.isBold, b.isItalic, b.offset_x ?? 0, (b.offset_y ?? 0) + stepPx, b.textColor, b.strokeColor)}
                              className="w-5 h-5 flex items-center justify-center text-[11px] font-bold text-[var(--fg-muted)] hover:text-[var(--accent-600)] hover:bg-[var(--surface-muted)] rounded transition-all cursor-pointer"
                            >
                              ↓
                            </button>
                          </ActionTooltip>
                        </div>

                        {/* Step size input */}
                        <div className="flex items-center space-x-0.5 pl-0.5">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={stepPx}
                            onChange={(e) => setStepPx(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                            className="w-8 h-5 text-center text-[10px] font-bold rounded-[4px] bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--accent-600)] focus:outline-none focus:border-[var(--accent-600)] shadow-2xs px-0.5 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            title={isEn ? "Nudge step size in pixels" : "Jarak pergeseran dalam piksel"}
                          />
                          <span className="text-[10px] text-[var(--fg-subtle)] font-mono">px</span>
                        </div>
                      </div>

                      <ActionTooltip label={isEn ? "Reset position offsets & rotation" : "Reset posisi & rotasi"}>
                        <button
                          type="button"
                          onClick={() => onSaveEditedBubble(b.id, b.text_translated, b.fontSize, b.fontFamily, b.isBold, b.isItalic, 0, 0, b.textColor, b.strokeColor, 0)}
                          className="text-[10.5px] font-semibold text-[var(--accent-600)] hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      </ActionTooltip>
                    </div>

                    {/* Rotation Control Row */}
                    <div className="flex items-center justify-between text-[10.5px] pt-1.5 border-t border-[var(--border)]/50">
                      <span className="text-[var(--fg-subtle)] font-medium">{isEn ? "Rotation:" : "Rotasi:"}</span>
                      <div className="flex items-center space-x-1">
                        {[-15, 0, 15].map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() =>
                              onSaveEditedBubble(
                                b.id,
                                b.text_translated,
                                b.fontSize,
                                b.fontFamily,
                                b.isBold,
                                b.isItalic,
                                b.offset_x,
                                b.offset_y,
                                b.textColor,
                                b.strokeColor,
                                deg === 0 ? 0 : Math.round(((b.rotation || 0) + deg) % 360)
                              )
                            }
                            className="px-2 py-0.5 rounded-[5px] bg-[var(--surface)] border border-[var(--border)] text-[10.5px] font-bold text-[var(--fg)] hover:border-[var(--accent-600)] hover:text-[var(--accent-600)] transition-all cursor-pointer shadow-2xs"
                          >
                            {deg > 0 ? `+${deg}°` : `${deg}°`}
                          </button>
                        ))}
                        <span className="text-[10.5px] font-mono font-bold text-[var(--accent-600)] min-w-[28px] text-center">
                          {b.rotation || 0}°
                        </span>
                      </div>
                    </div>

                    {/* Text Color Row */}
                    <div className="flex items-center justify-between text-[10.5px] bg-[var(--surface-muted)] p-1.5 rounded-[6px] border border-[var(--border)]/60">
                      <span className="text-[var(--fg-subtle)] font-semibold">{isEn ? "Text Color:" : "Warna Teks:"}</span>
                      <div className="flex items-center space-x-1.5">
                        {COLOR_PRESETS_TEXT.map((cp) => (
                          <ActionTooltip key={cp.color} label={isEn ? `Text Color: ${cp.name} (${cp.color})` : `Warna Teks: ${cp.name} (${cp.color})`}>
                            <button
                              type="button"
                              onClick={() => onSaveEditedBubble(b.id, b.text_translated, b.fontSize, b.fontFamily, b.isBold, b.isItalic, b.offset_x, b.offset_y, cp.color, b.strokeColor)}
                              className={`w-4 h-4 rounded-full border shadow-2xs transition-transform cursor-pointer ${
                                (b.textColor || "#000000").toLowerCase() === cp.color.toLowerCase() ? "scale-125 ring-2 ring-[var(--accent-600)]" : "border-[var(--border)] hover:scale-110"
                              }`}
                              style={{ backgroundColor: cp.color }}
                            />
                          </ActionTooltip>
                        ))}
                        {/* Custom Color Wheel Input */}
                        <ActionTooltip label={isEn ? "Custom Color Picker (Hex)" : "Warna Kustom (Kode Hex)"} align="right">
                          <label className="relative w-5 h-5 rounded-full border border-[var(--border)] hover:border-[var(--accent-600)] cursor-pointer overflow-hidden flex items-center justify-center bg-[var(--surface)] hover:bg-[var(--surface-muted)] shadow-2xs hover:scale-110 transition-all">
                            <Palette className="w-3 h-3 text-[var(--accent-600)]" />
                            <input
                              type="color"
                              value={b.textColor || "#000000"}
                              onChange={(e) => handleDebouncedColorChange(b, e.target.value, undefined)}
                              className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                            />
                          </label>
                        </ActionTooltip>
                      </div>
                    </div>

                    {/* Stroke Color Row */}
                    <div className="flex items-center justify-between text-[10.5px] bg-[var(--surface-muted)] p-1.5 rounded-[6px] border border-[var(--border)]/60">
                      <span className="text-[var(--fg-subtle)] font-semibold">{isEn ? "Outline:" : "Garis Tepi:"}</span>
                      <div className="flex items-center space-x-1.5">
                        {COLOR_PRESETS_STROKE.map((cp) => (
                          <ActionTooltip key={cp.color} label={isEn ? `Outline Color: ${cp.name} (${cp.color})` : `Warna Outline: ${cp.name} (${cp.color})`}>
                            <button
                              type="button"
                              onClick={() => onSaveEditedBubble(b.id, b.text_translated, b.fontSize, b.fontFamily, b.isBold, b.isItalic, b.offset_x, b.offset_y, b.textColor, cp.color)}
                              className={`w-4 h-4 rounded-full border shadow-2xs transition-transform cursor-pointer ${
                                (b.strokeColor || "#ffffff").toLowerCase() === cp.color.toLowerCase() ? "scale-125 ring-2 ring-[var(--accent-600)]" : "border-[var(--border)] hover:scale-110"
                              }`}
                              style={{ backgroundColor: cp.color === "transparent" ? "#94a3b8" : cp.color }}
                            />
                          </ActionTooltip>
                        ))}
                        {/* Custom Outline Color Picker Input */}
                        <ActionTooltip label={isEn ? "Custom Outline Color Picker (Hex)" : "Warna Outline Kustom (Kode Hex)"} align="right">
                          <label className="relative w-5 h-5 rounded-full border border-[var(--border)] hover:border-[var(--accent-600)] cursor-pointer overflow-hidden flex items-center justify-center bg-[var(--surface)] hover:bg-[var(--surface-muted)] shadow-2xs hover:scale-110 transition-all">
                            <Palette className="w-3 h-3 text-[var(--accent-600)]" />
                            <input
                              type="color"
                              value={b.strokeColor || "#ffffff"}
                              onChange={(e) => handleDebouncedColorChange(b, undefined, e.target.value)}
                              className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                            />
                          </label>
                        </ActionTooltip>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: INPAINT & AKSI */}
                {getSubTab(b.id) === "actions" && (
                  <div className="flex items-center space-x-2">
                    {/* Restore Original Bubble */}
                    <button
                      type="button"
                      onClick={() => onSaveEditedBubble(b.id, "__ORIGINAL__", b.fontSize, b.fontFamily, b.isBold, b.isItalic, b.offset_x, b.offset_y, b.textColor, b.strokeColor)}
                      className="h-7 px-2.5 rounded-[6px] bg-[var(--surface-muted)] hover:bg-[var(--surface)] border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)] text-[11px] font-medium transition-all flex items-center space-x-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3 text-[var(--accent-600)]" />
                      <span>{isEn ? "Restore Original" : "Kembalikan Asli"}</span>
                    </button>

                    {/* Trigger Re-Inpaint */}
                    {onReinpaintBubble && (
                      <button
                        type="button"
                        onClick={() => onReinpaintBubble(b.id)}
                        className="h-7 px-2.5 rounded-[6px] bg-[var(--accent-50)] dark:bg-[var(--accent-600)]/20 hover:bg-[var(--accent-100)] border border-[var(--accent-600)]/40 text-[var(--accent-600)] text-[11px] font-semibold transition-all flex items-center space-x-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-[var(--accent-600)]" />
                        <span>{t.result.btnReinpaint}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
