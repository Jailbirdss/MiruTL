"use client";

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence, Reorder } from "framer-motion";
import { useI18n } from "@/lib/i18n";
import { ViewTabs, type ResultTab } from "./view-tabs";
import { CanvasViewer } from "./canvas-viewer";
import { TranslationList } from "./translation-list";
import { ArtRestoreBrush } from "./art-restore-brush";
import type { BubbleItem } from "./bubble-overlay";
import { Tooltip } from "@/components/ui/tooltip";
import { fetchImageExport } from "@/lib/image-export";
import type { ComicArchive, PageOutcome } from "@/lib/studio-jobs";

import JSZip from "jszip";
import {
  Download,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  FileText,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Archive,
  ImageIcon,
  Sparkles,
  Brush,
  FolderOpen,
  Languages,
  Check,
  Plus,
  Trash2,
  ArrowUpDown,
  X,
} from "lucide-react";
import { toast } from "sonner";

export interface BatchResultItem {
  pageIndex: number;
  fileName: string;
  zipOriginName?: string;
  archive?: ComicArchive;
  outcome?: PageOutcome;
  originalUrl: string;
  resultUrl: string;
  bubbles: BubbleItem[];
}

interface ResultScreenProps {
  batchResults: BatchResultItem[];
  currentBatchIndex: number;
  onSelectBatchIndex: (index: number) => void;
  onSaveEditedBubble: (
    pageIndex: number,
    bubbleId: number,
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
  onReinpaintBubble?: (pageIndex: number, bubbleId: number) => void;
  onUpdateBatchResult?: (pageIndex: number, updates: Partial<BatchResultItem>) => void;
  onRestoreProject?: (batchResults: any[]) => void;
  onAddBubble?: (pageIndex: number) => void;
  onDeleteBubble?: (pageIndex: number, bubbleId: number) => void;
  onUpdateBubbleBBox?: (pageIndex: number, bubbleId: number, newBBox: [number, number, number, number]) => void;
  onReorderPages?: (newBatch: BatchResultItem[]) => void;
  isReRendering?: boolean;
  targetLang?: string;
  onReTranslateLanguage?: (targetLang: string) => void;
  onTranslateAnother: () => void;
  onOpenLogSheet: () => void;
}

const langOptions = [
  { code: "id", label: "Indonesia" },
  { code: "en", label: "English" },
  { code: "jp", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
];

export const ResultScreen: React.FC<ResultScreenProps> = ({
  batchResults,
  currentBatchIndex,
  onSelectBatchIndex,
  onSaveEditedBubble,
  onReinpaintBubble,
  onUpdateBatchResult,
  onRestoreProject,
  onAddBubble,
  onDeleteBubble,
  onUpdateBubbleBBox,
  onReorderPages,
  isReRendering = false,
  targetLang = "id",
  onReTranslateLanguage,
  onTranslateAnother,
  onOpenLogSheet,
}) => {
  const { t, lang } = useI18n();
  const [activeTab, setActiveTab] = useState<ResultTab>("bubbles");
  const [showBubbles, setShowBubbles] = useState<boolean>(true);
  const [selectedBubbleId, setSelectedBubbleId] = useState<number | null>(null);

  // Auto Zoom & Pan ONLY when selecting from right-side Translation List
  const handleSelectBubbleWithZoom = (bId: number | null, autoPan: boolean = false) => {
    setSelectedBubbleId(bId);
    if (autoPan && bId !== null && transformRef.current && currentResult?.bubbles) {
      const bubble = currentResult.bubbles.find((b) => b.id === bId);
      if (bubble && bubble.bbox) {
        const [x1, y1, x2, y2] = bubble.bbox;
        const bubbleCenterX = (x1 + x2) / 2;
        const bubbleCenterY = (y1 + y2) / 2;

        const targetScale = 1.45;
        const instance = transformRef.current;

        if (instance?.zoomToElement) {
          try {
            const el = document.getElementById(`bubble-${bId}`);
            if (el) {
              // Standard smooth element zoom without misalignment
              instance.zoomToElement(el, targetScale, 300, "easeOutCubic");
              return;
            }
          } catch {}
        }
      }
    }
  };
  const [scalePercent, setScalePercent] = useState<number>(100);
  const [isZipping, setIsZipping] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);
  const [showArtRestoreModal, setShowArtRestoreModal] = useState<boolean>(false);
  const [showReorderModal, setShowReorderModal] = useState<boolean>(false);
  const [tempBatchList, setTempBatchList] = useState<BatchResultItem[]>([]);

  useEffect(() => {
    if (showReorderModal) {
      setTempBatchList([...batchResults]);
    }
  }, [showReorderModal, batchResults]);

  const [swappingIdx, setSwappingIdx] = useState<number | null>(null);

  const movePage = (fromIdx: number, offset: number) => {
    const toIdx = fromIdx + offset;
    if (toIdx < 0 || toIdx >= tempBatchList.length) return;
    setSwappingIdx(fromIdx);
    const copy = [...tempBatchList];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setTempBatchList(copy);
    setTimeout(() => setSwappingIdx(null), 380);
  };

  const handleApplyReorder = () => {
    const reindexed = tempBatchList.map((item, idx) => ({
      ...item,
      pageIndex: idx,
    }));
    if (onReorderPages) {
      onReorderPages(reindexed);
    }
    setShowReorderModal(false);
    toast.success(lang === "en" ? "Page order updated!" : "Urutan halaman berhasil diperbarui!");
  };

  const transformRef = useRef<any>(null);
  const exportDropdownRef = useRef<HTMLDivElement>(null);
  const langDropdownRef = useRef<HTMLDivElement>(null);

  // Close export dropdown when clicking outside
  useEffect(() => {
    if (!isExportOpen) return;
    const handler = (e: MouseEvent) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target as Node)) {
        setIsExportOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isExportOpen]);

  // Close language dropdown when clicking outside
  useEffect(() => {
    if (!isLangDropdownOpen) return;
    const handler = (e: MouseEvent) => {
      if (langDropdownRef.current && !langDropdownRef.current.contains(e.target as Node)) {
        setIsLangDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isLangDropdownOpen]);

  // Hold Tab key to peek original comic image
  const [isTabPeeking, setIsTabPeeking] = useState(false);
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing inside text input or textarea
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      if (e.key === "Tab") {
        e.preventDefault();
        setIsTabPeeking(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        setIsTabPeeking(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  const isEn = lang === "en";
  const currentResult = batchResults[currentBatchIndex] || null;
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open], [data-settings-dialog]")) return;
      if (showArtRestoreModal) setShowArtRestoreModal(false);
      else if (showReorderModal) setShowReorderModal(false);
      else if (isExportOpen) setIsExportOpen(false);
      else if (isLangDropdownOpen) setIsLangDropdownOpen(false);
      else return;
      event.preventDefault();
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [showArtRestoreModal, showReorderModal, isExportOpen, isLangDropdownOpen]);

  const handleZoomIn = () => {
    if (transformRef.current) {
      transformRef.current.zoomIn(0.25);
    }
  };

  const handleZoomOut = () => {
    if (transformRef.current) {
      transformRef.current.zoomOut(0.25);
    }
  };

  const handleResetZoom = () => {
    if (transformRef.current) {
      transformRef.current.resetTransform();
    }
  };

  const resolveFullUrl = (url?: string) => {
    if (!url) return "";
    if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) return url;
    const backend = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000";
    return `${backend}${url.startsWith("/") ? "" : "/"}${url}`;
  };

  const handleDownloadSingle = async () => {
    if (!currentResult?.resultUrl) return;
    try {
      const fullUrl = resolveFullUrl(currentResult.resultUrl);
      const { blob, fileName: defaultFileName, type, extension } = await fetchImageExport(fullUrl, currentResult.fileName);

      // Native Windows Save File Picker API (Chrome/Edge/Opera/Studio)
      if ("showSaveFilePicker" in window) {
        try {
          const handle = await (window as any).showSaveFilePicker({
            suggestedName: defaultFileName,
            types: [
              {
                description: "Image File",
                accept: { [type]: [extension] },
              },
            ],
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          toast.success(t.result.toastDownloadSuccess);
          return;
        } catch (err: any) {
          if (err.name === "AbortError") return; // User cancelled save picker
        }
      }

      // Fallback standard download
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = defaultFileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(t.result.toastDownloadSuccess);
    } catch {
      toast.error(t.result.toastDownloadError);
    }
  };

  const archiveOf = (item: BatchResultItem) => item.archive?.name || item.zipOriginName;
  const groupOf = (item: BatchResultItem) => item.archive?.id || item.zipOriginName || "";
  const archiveGroups = Array.from(new Set(batchResults.map(groupOf)));
  const sourceArchive = archiveGroups.length === 1 ? archiveOf(batchResults[0]) : undefined;

  const createImageArchive = async () => {
    const zip = new JSZip();
    const usedPaths = new Set<string>();
    for (const [index, item] of batchResults.entries()) {
      if (!item.resultUrl) continue;
      const { blob, fileName } = await fetchImageExport(resolveFullUrl(item.resultUrl), item.fileName || `page_${index + 1}`);
      const groupName = (archiveOf(item) || (isEn ? "Images" : "Gambar")).replace(/\.(zip|cbz)$/i, "").replace(/[<>:"/\\|?*]/g, "_");
      const groupNumber = archiveGroups.indexOf(groupOf(item)) + 1;
      const folder = archiveGroups.length > 1 ? `${String(groupNumber).padStart(3, "0")}-${groupName}/` : "";
      const name = fileName.replace(/[<>:"/\\|?*]/g, "_");
      let path = folder + name;
      let suffix = 1;
      while (usedPaths.has(path.toLowerCase())) {
        path = `${folder}${suffix++}-${name}`;
      }
      usedPaths.add(path.toLowerCase());
      zip.file(path, blob);
    }
    return zip.generateAsync({ type: "blob" });
  };

  const handleDownloadZip = async () => {
    if (!batchResults || batchResults.length === 0) return;
    setIsZipping(true);
    try {
      const zipContent = await createImageArchive();
      const zipOrigin = sourceArchive;
      let defaultZipName = "";
      if (zipOrigin) {
        const base = zipOrigin.replace(/\.(zip|cbz)$/i, "");
        defaultZipName = `MiruTL_${base}_Translated.zip`;
      } else {
        const firstFileName = batchResults[0]?.fileName || "";
        const baseZipName = firstFileName ? firstFileName.split(".")[0] : "manga";
        defaultZipName = `MiruTL_${baseZipName}_Translated.zip`;
      }

      // Native Windows Save File Picker API for ZIP
      if ("showSaveFilePicker" in window) {
        try {
          const handle = await (window as any).showSaveFilePicker({
            suggestedName: defaultZipName,
            types: [
              {
                description: "ZIP Archive",
                accept: { "application/zip": [".zip"] },
              },
            ],
          });
          const writable = await handle.createWritable();
          await writable.write(zipContent);
          await writable.close();
          toast.success(t.result.zipSuccess(batchResults.length));
          return;
        } catch (err: any) {
          if (err.name === "AbortError") return; // User cancelled save picker
        }
      }

      const url = window.URL.createObjectURL(zipContent);
      const a = document.createElement("a");
      a.href = url;
      a.download = defaultZipName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(t.result.zipSuccess(batchResults.length));
    } catch {
      toast.error(t.result.zipError);
    } finally {
      setIsZipping(false);
    }
  };

  const handleDownloadCbz = async () => {
    if (!batchResults || batchResults.length === 0) return;
    setIsZipping(true);
    try {
      const zipContent = await createImageArchive();
      const zipOrigin = sourceArchive;
      let defaultName = "";
      if (zipOrigin) {
        const base = zipOrigin.replace(/\.(zip|cbz)$/i, "");
        defaultName = `MiruTL_${base}_Comic.cbz`;
      } else {
        const firstFileName = batchResults[0]?.fileName || "";
        const baseName = firstFileName ? firstFileName.split(".")[0] : "manga";
        defaultName = `MiruTL_${baseName}_Comic.cbz`;
      }

      const url = window.URL.createObjectURL(zipContent);
      const a = document.createElement("a");
      a.href = url;
      a.download = defaultName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(t.result.toastExportSuccess(".CBZ"));
    } catch {
      toast.error(t.result.zipError);
    } finally {
      setIsZipping(false);
    }
  };

  const handleSaveProject = () => {
    try {
      const projectData = {
        version: "1.0",
        appName: "MiruTL Studio",
        savedAt: new Date().toISOString(),
        batchResults: batchResults,
      };
      const jsonStr = JSON.stringify(projectData, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `MiruTL_Project_${Date.now()}.mirutl`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(t.result.toastSaveProjectSuccess);
    } catch {
      toast.error(isEn ? "Could not save the project file." : "Gagal menyimpan berkas proyek.");
    }
  };

  const handleLoadProject = () => {
    if (!onRestoreProject) return;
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
              toast.success(t.result.toastLoadProjectSuccess);
            }
          } catch {
            toast.error(isEn ? "The project file format is invalid." : "Format berkas proyek tidak valid.");
          }
        };
        reader.readAsText(file);
      }
    };
    input.click();
  };

  const handleDownloadPdf = async () => {
    if (!batchResults || batchResults.length === 0) return;
    setIsZipping(true);
    try {
      const printWin = window.open("", "_blank");
      if (!printWin) {
        toast.error(isEn ? "Could not open the PDF window. Allow pop-ups and try again." : "Gagal membuka jendela PDF. Izinkan pop-up lalu coba lagi.");
        return;
      }

      let pagesHtml = "";
      for (let i = 0; i < batchResults.length; i++) {
        const item = batchResults[i];
        if (item.resultUrl) {
          pagesHtml += `<div style="page-break-after: always; display: flex; justify-content: center; align-items: center; min-height: 100vh; background: #000;"><img src="${item.resultUrl}" style="max-width: 100%; max-height: 100vh; object-fit: contain;" /></div>`;
        }
      }

      printWin.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>MiruTL_Comic_Document</title>
            <style>
              @page { size: auto; margin: 0mm; }
              body { margin: 0; padding: 0; background: #000; }
            </style>
          </head>
          <body>
            ${pagesHtml}
            <script>
              window.onload = function() {
                setTimeout(function() {
                  window.print();
                }, 500);
              };
            </script>
          </body>
        </html>
      `);
      printWin.document.close();
      toast.success(t.result.toastExportSuccess(".PDF"));
    } catch {
      toast.error(t.result.zipError);
    } finally {
      setIsZipping(false);
    }
  };

  if (!currentResult) {
    return (
      <div className="w-full min-h-[calc(100dvh-var(--app-header-height))] flex flex-col items-center justify-center p-6 bg-[var(--background)]">
        <div className="w-16 h-16 rounded-full bg-[var(--accent-50)] flex items-center justify-center mb-4 text-[var(--accent-600)]">
          <ImageIcon className="w-8 h-8" />
        </div>
        <h3 className="text-[16px] font-bold text-[var(--fg)] mb-1">{t.result.emptyStateTitle}</h3>
        <p className="text-[13px] text-[var(--fg-subtle)] max-w-sm text-center mb-4">{t.result.emptyStateBody}</p>
        <button
          type="button"
          onClick={onTranslateAnother}
          className="h-10 px-5 rounded-[8px] bg-[var(--accent-600)] text-white text-[13px] font-semibold"
        >
          {t.result.emptyStateAction}
        </button>
      </div>
    );
  }

  return (
    <div className="w-full h-[calc(100dvh-var(--app-header-height))] bg-[var(--surface-muted)] flex flex-col relative overflow-hidden">
      {/* ---------------- TOP HEADER TOOLBAR ---------------- */}
      <div className="h-[56px] bg-[var(--surface)] border-b border-[var(--border)] px-3 sm:px-4 flex items-center justify-between z-30 flex-shrink-0 relative gap-2 overflow-visible">
        {/* Left: View Mode Tabs & Log Link */}
        <div className="flex items-center space-x-2 flex-shrink-0">
          <ViewTabs activeTab={activeTab} onTabChange={setActiveTab} />

          <Tooltip content={t.result.linkLogDetails} side="bottom">
            <button
              type="button"
              onClick={onOpenLogSheet}
              className="text-[12px] text-[var(--accent-600)] dark:text-[var(--accent-500)] hover:underline font-semibold flex items-center space-x-1 px-2 py-1 rounded-[6px] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{t.result.linkLogDetails}</span>
            </button>
          </Tooltip>
        </div>

        {/* Center: Compact Page Switcher & Zoom Controls & Bubble Toggle */}
        <div className="flex items-center space-x-1.5 flex-shrink-0">
          {/* Compact Page Switcher (e.g. "1 / 3") */}
          {batchResults.length > 1 && (
            <div className="flex items-center space-x-1 bg-[var(--surface-muted)] px-2 py-1 rounded-[8px] border border-[var(--border)] select-none">
              <Tooltip content={isEn ? "Previous page" : "Halaman sebelumnya"} side="bottom">
                <button
                  type="button"
                  disabled={currentBatchIndex === 0}
                  onClick={() => onSelectBatchIndex(currentBatchIndex - 1)}
                  className="p-0.5 rounded-[4px] hover:bg-[var(--border)] disabled:opacity-30 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </Tooltip>

              <span className="text-[12px] font-bold text-[var(--fg)] tabular-nums px-1.5">
                {currentBatchIndex + 1} / {batchResults.length}
              </span>

              <Tooltip content={isEn ? "Next page" : "Halaman selanjutnya"} side="bottom">
                <button
                  type="button"
                  disabled={currentBatchIndex === batchResults.length - 1}
                  onClick={() => onSelectBatchIndex(currentBatchIndex + 1)}
                  className="p-0.5 rounded-[4px] hover:bg-[var(--border)] disabled:opacity-30 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>
          )}

          {archiveGroups.length > 1 && (
            <select aria-label={isEn ? "Jump to comic" : "Pilih judul komik"}
              value={currentResult ? groupOf(currentResult) : ""}
              onChange={(event) => onSelectBatchIndex(batchResults.findIndex((page) => groupOf(page) === event.target.value))}
              className="max-w-44 truncate rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs">
              {archiveGroups.map((id) => {
                const first = batchResults.find((page) => groupOf(page) === id);
                return <option key={id} value={id}>{(first && archiveOf(first)) || (isEn ? "Images" : "Gambar")}</option>;
              })}
            </select>
          )}
          {currentResult?.outcome === "no_text" && (
            <span className="rounded-md bg-[var(--surface-muted)] px-2 py-1 text-xs text-[var(--fg-muted)]">
              {isEn ? "No text found" : "Tidak ada teks"}
            </span>
          )}
          {currentResult?.outcome === "typeset" && (
            <span className="rounded-md bg-[var(--surface-muted)] px-2 py-1 text-xs text-[var(--fg-muted)]">
              {isEn ? "Typeset only" : "Penataan teks"}
            </span>
          )}

          {/* Bubbles Checkbox Toggle */}
          {activeTab === "bubbles" && (
            <Tooltip content={isEn ? "Toggle speech bubble outline boxes on canvas" : "Tampilkan / sembunyikan kotak garis gelembung di kanvas"} side="bottom">
              <label
                className="flex items-center space-x-1.5 text-[12px] text-[var(--fg-muted)] font-semibold cursor-pointer bg-[var(--surface-muted)] px-2.5 py-1 rounded-[8px] border border-[var(--border)] select-none"
              >
                <input
                  type="checkbox"
                  checked={showBubbles}
                  onChange={(e) => setShowBubbles(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-[var(--border)] text-[var(--accent-600)] cursor-pointer"
                />
                <span className="hidden md:inline">{t.result.toggleBubbles}</span>
              </label>
            </Tooltip>
          )}

          {/* Zoom Controls */}
          <div className="flex items-center space-x-0.5 bg-[var(--surface-muted)] p-1 rounded-[8px] border border-[var(--border)]">
            <Tooltip content={isEn ? "Zoom out canvas" : "Perkecil tampilan kanvas"} side="bottom">
              <button
                type="button"
                onClick={handleZoomOut}
                className="w-6 h-6 rounded-[5px] hover:bg-[var(--surface)] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
                aria-label={t.result.zoomOut}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
            </Tooltip>

            <span className="text-[11.5px] font-mono font-bold text-[var(--fg)] min-w-[34px] text-center tabular-nums">
              {scalePercent}%
            </span>

            <Tooltip content={isEn ? "Zoom in canvas" : "Perbesar tampilan kanvas"} side="bottom">
              <button
                type="button"
                onClick={handleZoomIn}
                className="w-6 h-6 rounded-[5px] hover:bg-[var(--surface)] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
                aria-label={t.result.zoomIn}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </Tooltip>

            <Tooltip content={isEn ? "Fit image to screen (100%)" : "Pas kanvas ke layar (100%)"} side="bottom">
              <button
                type="button"
                onClick={handleResetZoom}
                className="w-6 h-6 rounded-[5px] hover:bg-[var(--surface)] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
                aria-label={t.result.fit}
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Right: ACTION BUTTONS */}
        <div className="flex items-center space-x-1.5 flex-shrink-0">
          {/* Target Language Switcher (Framer Motion Animated Dropdown) */}
          <div className="relative" ref={langDropdownRef}>
            <Tooltip content={isEn ? "Directly re-translate to another target language" : "Langsung terjemahkan ke bahasa lain"} side="bottom">
              <button
                type="button"
                onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
                className="h-9 px-3 rounded-[8px] bg-[var(--surface-muted)] hover:bg-[var(--accent-50)] dark:hover:bg-[var(--accent-600)]/20 hover:border-[var(--accent-600)]/60 border border-[var(--border)] text-[var(--fg)] text-[12px] font-bold transition-all flex items-center space-x-1.5 shadow-2xs cursor-pointer group select-none"
              >
                <Languages className="w-3.5 h-3.5 text-[var(--accent-600)] group-hover:scale-110 transition-transform" />
                <span className="text-[var(--accent-600)] dark:text-[var(--accent-500)]">
                  {langOptions.find((o) => o.code === targetLang)?.label || "Indonesia"}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-[var(--fg-muted)] transition-transform duration-200 ${isLangDropdownOpen ? "rotate-180" : ""}`} />
              </button>
            </Tooltip>

            <AnimatePresence>
              {isLangDropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute right-0 mt-1.5 w-44 bg-[var(--surface)] border border-[var(--border)] rounded-[12px] shadow-xl p-1.5 z-50 text-[12.5px] space-y-0.5"
                >
                  <div className="px-2.5 py-1 text-[10px] font-bold text-[var(--fg-subtle)] uppercase tracking-wider">
                    {isEn ? "Target Language" : "Bahasa Terjemahan"}
                  </div>
                  {langOptions.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setIsLangDropdownOpen(false);
                        if (onReTranslateLanguage && opt.code !== targetLang) {
                          onReTranslateLanguage(opt.code);
                        }
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-[8px] font-medium flex items-center justify-between transition-colors cursor-pointer ${
                        targetLang === opt.code
                          ? "bg-[var(--accent-50)] dark:bg-[var(--accent-600)]/20 text-[var(--accent-600)] dark:text-[var(--accent-500)] font-bold"
                          : "hover:bg-[var(--surface-muted)] text-[var(--fg)]"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {targetLang === opt.code && (
                        <Check className="w-3.5 h-3.5 text-[var(--accent-600)] dark:text-[var(--accent-500)]" />
                      )}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Art Restore Brush Button */}
          <Tooltip content={isEn ? "Open Art Restore Brush to restore original artwork or clean background" : "Buka Kuas Restorasi untuk mengembalikan gambar komik asli"} side="bottom">
            <button
              type="button"
              onClick={() => setShowArtRestoreModal(true)}
              className="h-9 px-3 rounded-[8px] bg-[var(--surface-muted)] hover:bg-[var(--accent-50)] dark:hover:bg-[var(--accent-600)]/20 hover:border-[var(--accent-600)]/60 border border-[var(--border)] text-[var(--fg)] text-[12.5px] font-semibold transition-all flex items-center space-x-1.5 shadow-2xs cursor-pointer group"
            >
              <Brush className="w-3.5 h-3.5 text-[var(--accent-600)] group-hover:scale-110 transition-transform" />
              <span className="hidden lg:inline">{isEn ? "Art Restore Brush" : "Kuas Restorasi"}</span>
            </button>
          </Tooltip>

          <Tooltip content={t.result.btnTranslateAnother} side="bottom">
            <button
              type="button"
              onClick={onTranslateAnother}
              className="h-9 px-3 rounded-[8px] bg-[var(--surface-muted)] hover:bg-[var(--surface)] border border-[var(--border)] text-[var(--fg)] text-[12.5px] font-semibold transition-all flex items-center space-x-1.5 shadow-2xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[var(--fg-muted)]" />
              <span className="hidden xl:inline">{t.result.btnTranslateAnother}</span>
            </button>
          </Tooltip>

          {/* Unified Export & Save Dropdown Menu */}
          <div className="relative" ref={exportDropdownRef}>
            <button
              type="button"
              onClick={() => setIsExportOpen(!isExportOpen)}
              disabled={isZipping}
              className="h-9 px-3.5 rounded-[8px] bg-[var(--accent-600)] hover:bg-[var(--accent-500)] text-white text-[12.5px] font-semibold transition-all flex items-center space-x-2 shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isZipping ? t.result.zippingLabel : (isEn ? "Export & Save" : "Unduh / Ekspor")}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExportOpen ? "rotate-180" : ""}`} />
            </button>

            <AnimatePresence>
              {isExportOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute right-0 mt-1.5 w-60 bg-[var(--surface)] border border-[var(--border)] rounded-[12px] shadow-xl p-1.5 z-50 text-[12.5px] space-y-0.5"
                  onClick={() => setIsExportOpen(false)}
                >
                <div className="px-2.5 py-1 text-[10px] font-bold text-[var(--fg-subtle)] uppercase tracking-wider">
                  {isEn ? "Export Options" : "Opsi Penyimpanan"}
                </div>

                <button
                  type="button"
                  onClick={handleDownloadSingle}
                  className="w-full text-left px-2.5 py-2 rounded-[8px] hover:bg-[var(--surface-muted)] text-[var(--fg)] font-medium flex items-center space-x-2.5 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[var(--accent-600)]" />
                  <span>{isEn ? "Download this page" : "Unduh halaman ini"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="w-full text-left px-2.5 py-2 rounded-[8px] hover:bg-[var(--surface-muted)] text-[var(--fg)] font-medium flex items-center space-x-2.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>{isEn ? "Export Document (.PDF)" : "Ekspor Dokumen (.PDF)"}</span>
                </button>

                {batchResults.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={handleDownloadZip}
                      className="w-full text-left px-2.5 py-2 rounded-[8px] hover:bg-[var(--surface-muted)] text-[var(--fg)] font-medium flex items-center space-x-2.5 transition-colors cursor-pointer"
                    >
                      <Archive className="w-4 h-4 text-blue-600" />
                      <span>{isEn ? "Download All Pages (.ZIP)" : "Unduh Semua Halaman (.ZIP)"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadCbz}
                      className="w-full text-left px-2.5 py-2 rounded-[8px] hover:bg-[var(--surface-muted)] text-[var(--fg)] font-medium flex items-center space-x-2.5 transition-colors cursor-pointer"
                    >
                      <Archive className="w-4 h-4 text-indigo-600" />
                      <span>{isEn ? "Export e-Comic (.CBZ)" : "Ekspor e-Comic (.CBZ)"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReorderModal(true)}
                      className="w-full text-left px-2.5 py-2 rounded-[8px] hover:bg-[var(--accent-600)]/15 text-[var(--accent-600)] font-bold flex items-center space-x-2.5 transition-colors cursor-pointer border-t border-[var(--border)] mt-1 pt-2"
                    >
                      <ArrowUpDown className="w-4 h-4 text-[var(--accent-600)]" />
                      <span>{isEn ? "Reorder Comic Pages..." : "Urutkan Halaman Komik..."}</span>
                    </button>
                  </>
                )}

                <div className="border-t border-[var(--border)] my-1" />

                <button
                  type="button"
                  onClick={handleSaveProject}
                  className="w-full text-left px-2.5 py-2 rounded-[8px] hover:bg-[var(--surface-muted)] text-[var(--fg)] font-medium flex items-center space-x-2.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[var(--accent-600)]" />
                  <span>{isEn ? "Save Studio Project (.mirutl)" : "Simpan Proyek Studio (.mirutl)"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleLoadProject}
                  className="w-full text-left px-2.5 py-2 rounded-[8px] hover:bg-[var(--surface-muted)] text-[var(--fg)] font-medium flex items-center space-x-2.5 transition-colors cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4 text-[var(--accent-600)]" />
                  <span>{isEn ? "Open Studio Project (.mirutl)" : "Buka Proyek Studio (.mirutl)"}</span>
                </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* ---------------- MAIN CANVAS & SIDEBAR AREA ---------------- */}
      <div className="flex-1 flex relative overflow-hidden">
        {/* Canvas Area */}
        <div className="flex-1 h-full relative flex items-center justify-center overflow-hidden">
          <CanvasViewer
            activeTab={isTabPeeking ? "original" : activeTab}
            originalUrl={currentResult.originalUrl}
            resultUrl={currentResult.resultUrl}
            bubbles={currentResult.bubbles}
            showBubbles={showBubbles}
            selectedBubbleId={selectedBubbleId}
            onSelectBubble={(id) => handleSelectBubbleWithZoom(id, false)}
            onSaveEditedBubble={(bId, text, sz, ff, bold, italic, ox, oy, tc, sc, rot) => onSaveEditedBubble(currentBatchIndex, bId, text, sz, ff, bold, italic, ox, oy, tc, sc, rot)}
            onDeleteBubble={onDeleteBubble ? (bId) => onDeleteBubble(currentBatchIndex, bId) : undefined}
            onUpdateBubbleBBox={onUpdateBubbleBBox ? (bId, newBBox) => onUpdateBubbleBBox(currentBatchIndex, bId, newBBox) : undefined}
            transformRef={transformRef}
            onScaleChange={(scale) => setScalePercent(scale)}
          />
        </div>

        {/* Translation List Side Panel */}
        {activeTab === "bubbles" && (
          <div className="w-[360px] h-full bg-[var(--surface)] border-l border-[var(--border)] flex-shrink-0 overflow-y-auto p-4 flex flex-col space-y-3">
            <TranslationList
              bubbles={currentResult.bubbles}
              selectedBubbleId={selectedBubbleId}
              onSelectBubble={(id) => handleSelectBubbleWithZoom(id, true)}
              onSaveEditedBubble={(bId, text, sz, ff, bold, italic, ox, oy, tc, sc, rot) => onSaveEditedBubble(currentBatchIndex, bId, text, sz, ff, bold, italic, ox, oy, tc, sc, rot)}
              onReinpaintBubble={(bId) => onReinpaintBubble && onReinpaintBubble(currentBatchIndex, bId)}
              onAddBubble={onAddBubble ? () => onAddBubble(currentBatchIndex) : undefined}
              isReRendering={isReRendering}
            />
          </div>
        )}
      </div>

      {/* Art Restore Brush — Fullscreen Animated Modal */}
      <AnimatePresence>
        {showArtRestoreModal && currentResult && (
          <motion.div
            key="art-restore-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[60]"
          >
            <ArtRestoreBrush
              originalUrl={currentResult.originalUrl}
              resultUrl={currentResult.resultUrl}
              onClose={() => setShowArtRestoreModal(false)}
              onSaveRestoredImage={(dataUrl) => {
                if (onUpdateBatchResult) {
                  onUpdateBatchResult(currentBatchIndex, { resultUrl: dataUrl });
                }
                setShowArtRestoreModal(false);
                toast.success(
                  isEn
                    ? "Restored artwork saved successfully!"
                    : "Hasil pemulihan seni komik berhasil disimpan!"
                );
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reorder Pages Modal */}
      <AnimatePresence>
        {showReorderModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowReorderModal(false)}
              className="absolute inset-0 bg-[#0E0D16]/60 backdrop-blur-xs"
            />

            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="relative w-full max-w-2xl bg-[var(--surface)] border border-[var(--border)] rounded-[20px] shadow-2xl p-5 overflow-hidden flex flex-col max-h-[85vh] z-10"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
                <div className="flex items-center space-x-2">
                  <div className="p-2 rounded-[10px] bg-[var(--accent-600)]/10 text-[var(--accent-600)]">
                    <ArrowUpDown className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-[15px] font-bold text-[var(--fg)]">
                      {isEn ? "Reorder Comic Pages" : "Urutkan Halaman Komik"}
                    </h3>
                    <p className="text-[12px] text-[var(--fg-subtle)]">
                      {isEn ? "Adjust page order for display and ZIP/PDF export." : "Sesuaikan urutan halaman untuk pratinjau dan ekspor ZIP/PDF."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowReorderModal(false)}
                  className="p-1.5 rounded-[8px] hover:bg-[var(--surface-muted)] text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Reorder Group (Fluid Drag-and-Drop & Spring Motion) */}
              <div className="flex-1 overflow-y-auto py-4 pr-1">
                <Reorder.Group
                  axis="x"
                  values={tempBatchList}
                  onReorder={setTempBatchList}
                  className="flex gap-3 overflow-x-auto py-2 items-center min-h-[220px]"
                >
                  {tempBatchList.map((item, idx) => (
                    <Reorder.Item
                      key={`${item.pageIndex}-${item.originalUrl}`}
                      value={item}
                      whileDrag={{ scale: 1.05, zIndex: 50 }}
                      className={`flex-shrink-0 w-48 p-3 rounded-[14px] border transition-colors flex flex-col items-center space-y-2 relative select-none cursor-grab active:cursor-grabbing ${
                        idx === currentBatchIndex
                          ? "bg-[var(--accent-600)]/10 border-[var(--accent-600)] ring-1 ring-[var(--accent-600)]"
                          : "bg-[var(--surface-muted)] border-[var(--border)] hover:border-[var(--border-strong)] shadow-xs"
                      }`}
                    >
                      {archiveOf(item) && groupOf(item) !== (tempBatchList[idx - 1] && groupOf(tempBatchList[idx - 1])) && (
                        <div className="w-full truncate border-b border-[var(--border)] pb-2 text-xs text-[var(--fg-muted)]">
                          {archiveOf(item)}
                        </div>
                      )}
                      {/* Page Badge */}
                      <div className="w-full flex items-center justify-between text-[11px] font-bold px-0.5">
                        <span className="px-2 py-0.5 rounded-full bg-[var(--accent-600)] text-white text-[10px]">
                          #{idx + 1}
                        </span>
                        <span className="text-[10px] text-[var(--fg-subtle)] truncate max-w-[95px]">
                          {item.fileName}
                        </span>
                      </div>

                      {/* Page Thumbnail */}
                      <div className="w-full h-32 rounded-[8px] bg-black/20 overflow-hidden flex items-center justify-center relative border border-[var(--border)]/40 pointer-events-none">
                        <img
                          src={resolveFullUrl(item.resultUrl || item.originalUrl)}
                          alt={`Page ${idx + 1}`}
                          className="w-full h-full object-contain"
                        />
                      </div>

                      {/* Move Buttons */}
                      <div className="w-full flex items-center justify-between pt-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            movePage(idx, -1);
                          }}
                          className="px-2.5 py-1 rounded-[6px] bg-[var(--surface)] hover:bg-[var(--border)] disabled:opacity-30 text-[11px] font-bold flex items-center space-x-1 cursor-pointer text-[var(--fg)] shadow-xs"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>{isEn ? "Left" : "Kiri"}</span>
                        </button>

                        <button
                          type="button"
                          disabled={idx === tempBatchList.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            movePage(idx, 1);
                          }}
                          className="px-2.5 py-1 rounded-[6px] bg-[var(--surface)] hover:bg-[var(--border)] disabled:opacity-30 text-[11px] font-bold flex items-center space-x-1 cursor-pointer text-[var(--fg)] shadow-xs"
                        >
                          <span>{isEn ? "Right" : "Kanan"}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </Reorder.Item>
                  ))}
                </Reorder.Group>
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-[var(--border)] flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowReorderModal(false)}
                  className="px-4 py-2 rounded-[8px] bg-[var(--surface-muted)] hover:bg-[var(--border)] text-[var(--fg)] text-[12.5px] font-semibold cursor-pointer"
                >
                  {isEn ? "Cancel" : "Batal"}
                </button>
                <button
                  type="button"
                  onClick={handleApplyReorder}
                  className="px-5 py-2 rounded-[8px] bg-[var(--accent-600)] hover:bg-[var(--accent-700)] text-white text-[12.5px] font-bold shadow-xs cursor-pointer"
                >
                  {isEn ? "Save Order" : "Simpan Urutan"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
