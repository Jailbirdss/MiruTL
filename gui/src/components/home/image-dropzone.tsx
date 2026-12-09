"use client";

import React, { useCallback, useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDropzone, type FileRejection } from "react-dropzone";
import JSZip from "jszip";
import { useI18n } from "@/lib/i18n";
import { UploadCloud, RefreshCw, Trash2, Layers, FileImage, Archive, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import type { StudioFile } from "@/lib/studio-jobs";

interface ImageDropzoneProps {
  files: StudioFile[];
  onFilesSelect: (files: StudioFile[]) => void;
  onFilesSet: (files: StudioFile[]) => void;
  onFileRemove: (index: number) => void;
  onClearAll: () => void;
}

type UploadMode = "single" | "bulk" | "zip";

interface ExtractedFile {
  name: string;
  blob: Blob;
  mimeType: string;
}

async function extractImagesFromZip(zipFile: Blob): Promise<ExtractedFile[]> {
  const zip = await JSZip.loadAsync(zipFile);
  const imageFiles: ExtractedFile[] = [];

  const entries = Object.values(zip.files).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true })
  );

  for (const entry of entries) {
    if (entry.dir) continue;
    const ext = entry.name.split(".").pop()?.toLowerCase();
    if (!["jpg", "jpeg", "png", "webp", "bmp"].includes(ext || "")) continue;

    const blob: Blob = await entry.async("blob");
    const mimeType =
      ext === "jpg" || ext === "jpeg" ? "image/jpeg"
      : ext === "png" ? "image/png"
      : ext === "webp" ? "image/webp"
      : "image/bmp";

    imageFiles.push({ name: entry.name.split("/").pop() || entry.name, blob, mimeType });
  }

  return imageFiles;
}

export const ImageDropzone: React.FC<ImageDropzoneProps> = ({
  files,
  onFilesSelect,
  onFilesSet,
  onFileRemove,
  onClearAll,
}) => {
  const { t, lang } = useI18n();
  const [uploadMode, setUploadMode] = useState<UploadMode>("single");
  const [isExtractingZip, setIsExtractingZip] = useState(false);
  const extractingRef = useRef(false);
  const prevModeRef = useRef<UploadMode>("single");
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const isEn = lang === "en";

  const MODES: { key: UploadMode; label: string; icon: React.ReactNode }[] = [
    { key: "single", label: t.home.tabSingle, icon: <FileImage className="w-4 h-4" /> },
    { key: "bulk",   label: t.home.tabBulk,   icon: <Layers className="w-4 h-4" /> },
    { key: "zip",    label: t.home.tabZip,     icon: <Archive className="w-4 h-4" /> },
  ];

  const handleModeChange = (mode: UploadMode) => {
    if (mode === uploadMode) return;
    setSelectedIndices(new Set());
    prevModeRef.current = uploadMode;
    setUploadMode(mode);
    if (files.length) onClearAll();
  };

  const onDrop = useCallback(
    async (acceptedFiles: File[], rejectedFiles: FileRejection[]) => {
      if (!acceptedFiles || acceptedFiles.length === 0) {
        if (rejectedFiles.length > 0) {
          if (uploadMode === "zip") {
            toast.error(t.home.fileRejectedZip);
          } else {
            toast.error(t.home.fileRejectedImage);
          }
        }
        return;
      }

      if (uploadMode === "zip") {
        if (extractingRef.current) return;
        extractingRef.current = true;
        setIsExtractingZip(true);
        const selected: StudioFile[] = [];
        try {
          for (const zip of acceptedFiles) {
            const archive = { id: crypto.randomUUID(), name: zip.name };
            try {
              const extracted = await extractImagesFromZip(zip);
              if (!extracted.length) toast.error(`${zip.name} · ${t.home.extractEmpty}`);
              for (const image of extracted) {
                selected.push(Object.assign(new File([image.blob], image.name, { type: image.mimeType }), { archive }));
              }
            } catch {
              toast.error(`${zip.name} · ${t.home.extractError}`);
            }
          }
          if (selected.length) {
            onFilesSelect(selected);
            toast.success(t.home.extractSuccess(selected.length));
          }
        } finally {
          extractingRef.current = false;
          setIsExtractingZip(false);
        }
        return;
      }

      if (uploadMode === "single") {
        setSelectedIndices(new Set());
        onFilesSet([acceptedFiles[0]]);
      } else {
        onFilesSelect(acceptedFiles);
      }
    },
    [uploadMode, onFilesSelect, onFilesSet, t]
  );

  useEffect(() => {
    const pasteImage = (event: ClipboardEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('input:not([type=radio]):not([type=checkbox]), textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (document.querySelector('dialog[open], [aria-modal="true"]') || extractingRef.current) return;
      const extensions: Record<string, string> = {
        "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/bmp": "bmp",
      };
      const images = Array.from(event.clipboardData?.files ?? [])
        .filter((file) => extensions[file.type])
        .map((file, index) => new File([file], `clipboard-${Date.now()}-${index + 1}.${extensions[file.type]}`, { type: file.type }));
      if (!images.length) return;
      event.preventDefault();
      setSelectedIndices(new Set());
      if (uploadMode === "single" && images.length === 1) {
        onFilesSet(images);
      } else {
        prevModeRef.current = uploadMode;
        setUploadMode("bulk");
        onFilesSelect(images);
      }
    };
    window.addEventListener("paste", pasteImage);
    return () => window.removeEventListener("paste", pasteImage);
  }, [onFilesSelect, onFilesSet, uploadMode]);

  const acceptConfig: Record<string, string[]> = uploadMode === "zip"
    ? { "application/zip": [".zip", ".cbz"], "application/vnd.comicbook+zip": [".cbz"] }
    : {
        "image/jpeg": [".jpg", ".jpeg"],
        "image/png": [".png"],
        "image/webp": [".webp"],
        "image/bmp": [".bmp"],
      };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: acceptConfig,
    multiple: uploadMode !== "single",
    disabled: isExtractingZip,
  });

  const toggleSelectIndex = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIndices.size === files.length) {
      setSelectedIndices(new Set());
    } else {
      setSelectedIndices(new Set(files.map((_, i) => i)));
    }
  };

  const handleRemoveSelected = () => {
    if (selectedIndices.size === 0) return;
    const remainingFiles = files.filter((_, i) => !selectedIndices.has(i));
    onFilesSet(remainingFiles);
    setSelectedIndices(new Set());
  };

  const slideDir = MODES.findIndex(({ key }) => key === uploadMode) >= MODES.findIndex(({ key }) => key === prevModeRef.current) ? 1 : -1;

  return (
    <motion.div layout className="w-full space-y-3">
      {/* ── 3-Tab Mode Selector ──────────────────────────────── */}
      <div className="flex items-center space-x-1 bg-[var(--surface-muted)] p-1 rounded-[12px] border border-[var(--border)] w-fit mx-auto">
        {MODES.map((mode) => (
          <button
            key={mode.key}
            type="button"
            onClick={() => handleModeChange(mode.key)}
            className={`relative px-4 py-2 rounded-[8px] text-[13px] font-semibold transition-colors flex items-center space-x-1.5 z-10 ${
              uploadMode === mode.key
                ? "text-[var(--accent-600)] dark:text-[var(--accent-500)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            {uploadMode === mode.key && (
              <motion.div
                layoutId="upload-tab-highlight"
                className="absolute inset-0 bg-[var(--surface)] rounded-[8px] shadow-sm"
                style={{ zIndex: -1 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            {mode.icon}
            <span>{mode.label}</span>
          </button>
        ))}
      </div>

      {/* ── Animated Content Area ────────────────────────────── */}
      <div className="relative overflow-hidden">
        <AnimatePresence mode="wait" custom={slideDir}>
          <motion.div
            key={uploadMode}
            custom={slideDir}
            initial={{ opacity: 0, x: slideDir * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: slideDir * -28 }}
            transition={{ duration: 0.22, ease: [0.25, 0, 0, 1] }}
          >
            {/* ZIP hint note */}
            {uploadMode === "zip" && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, delay: 0.06 }}
                className="flex items-start space-x-2 text-[12px] text-[var(--fg-subtle)] mb-2 px-1"
              >
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 text-[var(--accent-600)] flex-shrink-0" />
                <span>{t.home.dropzoneZipHint}</span>
              </motion.div>
            )}

            <AnimatePresence mode="wait">
              {/* ── IDLE / DROP ZONE ─────────────────────────── */}
              {files.length === 0 ? (
                <div {...getRootProps()} className="w-full" key="idle">
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                    className={`w-full h-[240px] rounded-[20px] bg-[var(--surface)] border-[1.5px] cursor-pointer flex flex-col items-center justify-center p-6 text-center transition-all ${
                      isDragActive
                        ? "border-solid border-[var(--accent-500)] bg-[var(--accent-50)] dark:bg-[var(--accent-100)]/10 scale-[1.01]"
                        : "border-dashed border-[var(--border-strong)] hover:border-[var(--accent-300)] hover:bg-[var(--surface-muted)]/50"
                    }`}
                  >
                    <input {...getInputProps()} />

                    {isExtractingZip ? (
                      <>
                        <div className="w-16 h-16 rounded-full bg-[var(--accent-50)] dark:bg-[var(--accent-100)]/20 flex items-center justify-center mb-4">
                          <Archive className="w-8 h-8 text-[var(--accent-600)] animate-pulse" />
                        </div>
                        <p className="text-[15px] font-bold text-[var(--fg)] mb-1">{t.home.extractingZip}</p>
                        <p className="text-[13px] text-[var(--fg-subtle)]">{t.home.extractingZipSub}</p>
                      </>
                    ) : (
                      <>
                        <motion.div
                          animate={isDragActive ? { scale: 1.1 } : { scale: 1 }}
                          transition={{ duration: 0.15 }}
                          className="w-16 h-16 rounded-full bg-[var(--accent-50)] dark:bg-[var(--accent-100)]/20 flex items-center justify-center mb-4"
                        >
                          {uploadMode === "zip"
                            ? <Archive className="w-8 h-8 text-[var(--accent-600)] dark:text-[var(--accent-500)]" />
                            : uploadMode === "bulk"
                            ? <Layers className="w-8 h-8 text-[var(--accent-600)] dark:text-[var(--accent-500)]" />
                            : <UploadCloud className="w-8 h-8 text-[var(--accent-600)] dark:text-[var(--accent-500)]" />
                          }
                        </motion.div>

                        <p className="text-[15px] font-bold text-[var(--fg)] mb-1">
                          {isDragActive
                            ? t.home.dropzoneDragActive
                            : uploadMode === "single"
                            ? t.home.dropzoneTitleSingle
                            : uploadMode === "bulk"
                            ? t.home.dropzoneTitleBulk
                            : t.home.dropzoneTitleZip}
                        </p>
                        <p className="text-[13px] text-[var(--fg-subtle)] max-w-sm">
                          {uploadMode === "single"
                            ? t.home.dropzoneSubtitleSingle
                            : uploadMode === "bulk"
                            ? t.home.dropzoneSubtitleBulk
                            : t.home.dropzoneSubtitleZip}
                        </p>

                        {uploadMode !== "zip" && (
                          <p className="mt-1 text-xs text-[var(--fg-subtle)]">
                            {isEn ? "Paste an image with Ctrl+V" : "Tempel gambar dengan Ctrl+V"}
                          </p>
                        )}
                        {/* Format badge */}
                        <div className="mt-3 flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)]">
                          <span className="text-[11px] font-semibold text-[var(--fg-muted)]">
                            {uploadMode === "zip" ? "ZIP / CBZ" : "JPG · PNG · WebP · BMP"}
                          </span>
                        </div>
                      </>
                    )}
                  </motion.div>
                </div>
              ) : (
                /* ── QUEUE VIEW ─────────────────────────────── */
                <motion.div
                  key="queue"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-[16px] p-5 shadow-sm space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-[8px] bg-[var(--accent-50)] dark:bg-[var(--accent-100)]/20 flex items-center justify-center flex-shrink-0">
                        {uploadMode === "zip"
                          ? <Archive className="w-4 h-4 text-[var(--accent-600)]" />
                          : <Layers className="w-4 h-4 text-[var(--accent-600)]" />
                        }
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[14px] font-bold text-[var(--fg)] truncate">
                          {t.home.queueTitle(files.length)}
                        </h3>
                        <p className="text-[12px] text-[var(--fg-subtle)] truncate">{t.home.queueSubtitle}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                      {/* Select All Checkbox */}
                      {files.length > 1 && (
                        <label className="flex items-center space-x-1.5 text-[12px] font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer px-2.5 py-1.5 rounded-[6px] bg-[var(--surface-muted)] border border-[var(--border)] whitespace-nowrap flex-shrink-0 select-none">
                          <input
                            type="checkbox"
                            checked={selectedIndices.size === files.length && files.length > 0}
                            onChange={toggleSelectAll}
                            className="w-3.5 h-3.5 rounded border-[var(--border)] text-[var(--accent-600)] cursor-pointer"
                          />
                          <span>{t.home.btnSelectAll}</span>
                        </label>
                      )}

                      {/* Delete Selected Button */}
                      {selectedIndices.size > 0 && (
                        <button
                          type="button"
                          onClick={handleRemoveSelected}
                          className="h-8 px-3 rounded-[6px] bg-rose-500 hover:bg-rose-600 text-white text-[12px] font-semibold transition-all shadow-xs flex items-center space-x-1.5 whitespace-nowrap flex-shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t.home.btnRemoveSelected(selectedIndices.size)}</span>
                        </button>
                      )}

                      {uploadMode !== "single" && (
                        <div {...getRootProps()} className="flex-shrink-0">
                          <input {...getInputProps()} />
                          <button
                            type="button"
                            className="h-8 px-3 rounded-[6px] bg-[var(--surface-muted)] hover:bg-[var(--accent-50)] text-[var(--fg)] text-[12px] font-medium transition-colors flex items-center space-x-1.5 whitespace-nowrap"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-[var(--accent-600)]" />
                            <span>{t.home.btnAddMore}</span>
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => { setSelectedIndices(new Set()); onClearAll(); }}
                        className="h-8 px-3 rounded-[6px] hover:bg-[var(--error-bg)] text-[var(--error)] text-[12px] font-medium transition-colors whitespace-nowrap flex-shrink-0"
                      >
                        {t.home.btnRemoveAll}
                      </button>
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto [scrollbar-width:none] space-y-2 pr-1">
                    <AnimatePresence initial={false}>
                      {files.map((file, idx) => {
                        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
                        const showArchive = file.archive && file.archive.id !== files[idx - 1]?.archive?.id;
                        const isSelected = selectedIndices.has(idx);

                        return (
                          <motion.div
                            key={`${file.name}-${idx}`}
                            initial={{ opacity: 0, x: -12, height: 0 }}
                            animate={{ opacity: 1, x: 0, height: "auto" }}
                            exit={{ opacity: 0, x: 12, height: 0 }}
                            transition={{ duration: 0.15 }}
                          >
                            {showArchive && (
                              <p className="truncate border-t border-[var(--border)] py-2 text-xs font-semibold text-[var(--fg-muted)]">
                                {file.archive?.name}
                              </p>
                            )}
                            <div onClick={() => toggleSelectIndex(idx)}
                            className={`flex items-center justify-between p-2.5 rounded-[10px] border cursor-pointer transition-all ${
                              isSelected
                                ? "bg-[var(--accent-50)] dark:bg-[var(--accent-100)]/15 border-[var(--accent-600)] shadow-xs"
                                : "bg-[var(--surface-muted)] border-[var(--border)] hover:border-[var(--accent-300)]"
                            }`}
                          >
                            <div className="flex items-center space-x-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() => {
                                  toggleSelectIndex(idx);
                                }}
                                className="w-4 h-4 rounded border-[var(--border)] text-[var(--accent-600)] flex-shrink-0 cursor-pointer"
                              />

                              <div className="w-12 h-12 rounded-[8px] bg-[var(--surface)] border border-[var(--border)] overflow-hidden flex-shrink-0">
                                <QueueThumbnail file={file} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[13px] font-bold text-[var(--fg)] truncate max-w-[320px]">
                                  {t.home.pageLabel(idx + 1)}: {file.name}
                                </p>
                                <p className="text-[12px] text-[var(--fg-subtle)] tabular-nums">{sizeMb} MB</p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedIndices(new Set());
                                onFileRemove(idx);
                              }}
                              className="p-1.5 rounded-[6px] hover:bg-[var(--error-bg)] text-[var(--fg-subtle)] hover:text-[var(--error)] transition-colors flex-shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

function QueueThumbnail({ file }: {file: File}) {
  const thumbnail = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const preview = URL.createObjectURL(file);
    if (thumbnail.current) thumbnail.current.src = preview;
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  return <img ref={thumbnail} alt="" className="w-full h-full object-cover" />;
}
