"use client";

import React, { useState, useEffect, useRef } from "react";
import { AppShell, type ScreenState } from "@/components/shell/app-shell";
import { HomeScreen } from "@/components/home/home-screen";
import { ProcessScreen } from "@/components/process/process-screen";
import { ResultScreen, type BatchResultItem } from "@/components/result/result-screen";
import type { BubbleItem } from "@/components/result/bubble-overlay";
import { DetailLog, type LogEntry } from "@/components/process/detail-log";
import type { ErrorType } from "@/components/process/error-card";
import type { DeviceSpecs, SettingsDraft } from "@/components/shell/settings-sheet";
import { Toaster, toast } from "sonner";
import { FRIENDLY_LOG_MESSAGES } from "@/lib/copy";
import { languagePreference, useI18n } from "@/lib/i18n";
import { motion, AnimatePresence } from "framer-motion";
import { loadApiSettings, saveApiSettings } from "@/lib/api-settings";
import {
  BACKEND_URL, createJob, loadJob, readTranslation, sourceUrl, studioRequest, toBatchResult,
  type StudioFile, type StudioJob,
} from "@/lib/studio-jobs";

const ACTIVE_DRAFT = "mirutl_active_studio_draft";

function originalFromLegacyDraft(resultUrl: string): string | undefined {
  const url = new URL(resultUrl, BACKEND_URL);
  const match = /^\/output\/(upload_[a-f0-9]+)\/[^/]+$/.exec(url.pathname);
  if (url.origin === BACKEND_URL && match) {
    return `${BACKEND_URL}/output/${match[1]}/${match[1]}_original.jpg`;
  }
}

export default function Page() {
  const { t, lang } = useI18n();
  // Navigation & Screen State
  const [currentScreen, setCurrentScreen] = useState<ScreenState>("home");

  // Device & Server Info
  const [deviceSpecs, setDeviceSpecs] = useState<DeviceSpecs | null>(null);

  // Bulk File Upload Queue State
  const [files, setFiles] = useState<StudioFile[]>([]);
  const [job, setJob] = useState<StudioJob | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const preparationLock = useRef(false);
  const runningTask = useRef<Promise<void> | null>(null);
  const cancelRequested = useRef(false);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);

  // Translation Config State
  const [srcLang, setSrcLang] = useState("auto");
  const [tgtLang, setTgtLang] = useState("id");
  const [fontStyle, setFontStyle] = useState("auto");

  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft>({
    service: "openrouter",
    apiKey: "",
    modelId: "",
    endpointUrl: "",
    customPrompt: "",
    promptMode: "v2_universal",
    processingDevice: "auto",
    appLanguage: "system",
  });

  // Process Execution State
  const [currentStageIndex, setCurrentStageIndex] = useState(0); // 0..4
  const [completedStages, setCompletedStages] = useState(0);
  const [detectedLanguage, setDetectedLanguage] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<"connected" | "checking" | "working" | "offline">("connected");
  const [isCancelling, setIsCancelling] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [subProgressText, setSubProgressText] = useState("");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isFailed, setIsFailed] = useState(false);
  const [errorType, setErrorType] = useState<ErrorType>("generic");
  const [errorMessage, setErrorMessage] = useState("");

  // Batch Results State
  const [batchResults, setBatchResults] = useState<BatchResultItem[]>([]);
  const draftRecovery = useRef<AbortController | null>(null);
  const [currentBatchIndex, setCurrentBatchIndex] = useState(0);
  const [isReRendering, setIsReRendering] = useState(false);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);

  // Timer Ref
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Load Preferences & Config from localStorage
  useEffect(() => {
    const apiSettings = loadApiSettings(localStorage);
    const savedCustomPrompt = localStorage.getItem("manga_translator_custom_prompt");
    const savedPromptMode = localStorage.getItem("manga_translator_prompt_mode");
    const savedDevice = localStorage.getItem("manga_translator_device");
    const savedAppLang = localStorage.getItem("manga_translator_app_lang");
    const savedMemoryMode = localStorage.getItem("manga_translator_memory_mode");
    const savedDefaultFont = localStorage.getItem("manga_translator_default_font");
    const savedTextCase = localStorage.getItem("manga_translator_text_case");
    const savedConfidence = localStorage.getItem("manga_translator_confidence");
    const savedGlossary = localStorage.getItem("manga_translator_glossary");

    let parsedGlossary: Record<string, string> = {};
    try {
      const glossary = savedGlossary ? JSON.parse(savedGlossary) : null;
      if (glossary && typeof glossary === "object" && !Array.isArray(glossary)) {
        parsedGlossary = Object.fromEntries(Object.entries(glossary).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ));
      }
    } catch {
      // ignore
    }

    setSettingsDraft({
      ...apiSettings,
      customPrompt: savedCustomPrompt || "",
      promptMode: (savedPromptMode as any) || "v2_universal",
      processingDevice: savedDevice || "auto",
      appLanguage: languagePreference(savedAppLang),
      autoCleanup: localStorage.getItem("mirutl_auto_cleanup") !== "false",
      memoryMode: (savedMemoryMode as any) || "warm",
      defaultFont: savedDefaultFont || "auto",
      textCase: (savedTextCase as any) || "uppercase",
      confidenceThreshold: savedConfidence ? parseFloat(savedConfidence) : 0.45,
      glossary: parsedGlossary,
    });
  }, []);

  const handleSaveSettings = (newSettings: SettingsDraft) => {
    setSettingsDraft(newSettings);
    saveApiSettings(localStorage, newSettings);
    localStorage.setItem("mirutl_auto_cleanup", String(newSettings.autoCleanup ?? true));
    localStorage.setItem("manga_translator_custom_prompt", newSettings.customPrompt);
    localStorage.setItem("manga_translator_prompt_mode", newSettings.promptMode || "v2_universal");
    localStorage.setItem("manga_translator_device", newSettings.processingDevice);
    if (newSettings.memoryMode) {
      localStorage.setItem("manga_translator_memory_mode", newSettings.memoryMode);
    }
    if (newSettings.defaultFont) {
      localStorage.setItem("manga_translator_default_font", newSettings.defaultFont);
    }
    if (newSettings.textCase) {
      localStorage.setItem("manga_translator_text_case", newSettings.textCase);
    }
    if (newSettings.confidenceThreshold) {
      localStorage.setItem("manga_translator_confidence", newSettings.confidenceThreshold.toString());
    }
    if (newSettings.glossary) {
      localStorage.setItem("manga_translator_glossary", JSON.stringify(newSettings.glossary));
    }
  };

  // Fetch Health Info from Backend
  const checkHealth = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/health`);
      if (res.ok) {
        const data = await res.json();
        setDeviceSpecs(data);
      }
    } catch {
      // Backend offline fallback
    }
  };

  useEffect(() => {
    checkHealth();
    const controller = new AbortController();
    draftRecovery.current = controller;
    async function restoreDraft() {
      try {
        const saved = localStorage.getItem(ACTIVE_DRAFT);
        if (!saved) return;
        const draft = JSON.parse(saved);
        if (!Array.isArray(draft.batchResults)) return;
        const available: BatchResultItem[] = [];
        for (const item of draft.batchResults as BatchResultItem[]) {
          if (!item || typeof item.originalUrl !== "string" || typeof item.resultUrl !== "string") continue;
          const original = item.originalUrl.startsWith("blob:") ? originalFromLegacyDraft(item.resultUrl) : item.originalUrl;
          if (!original || item.resultUrl.startsWith("blob:")) continue;
          const responses = await Promise.all([original, item.resultUrl].map((value) => {
            const url = new URL(value, BACKEND_URL);
            return url.origin === BACKEND_URL
              ? fetch(url, { method: "HEAD", cache: "no-store", signal: controller.signal })
              : null;
          }));
          if (responses.some((response) => response?.status === 404 || response?.status === 410)) continue;
          if (responses.some((response) => response && !response.ok)) return;
          available.push({ ...item, originalUrl: original });
        }
        if (controller.signal.aborted || localStorage.getItem(ACTIVE_DRAFT) !== saved) return;
        if (available.length) {
          setBatchResults(available);
          if (typeof draft.targetLang === "string") setTgtLang(draft.targetLang);
          setCurrentScreen("result");
          toast.info(lang === "en" ? "Restored active studio session draft!" : "Draft sesi studio berhasil dipulihkan!");
        } else {
          localStorage.removeItem(ACTIVE_DRAFT);
        }
      } catch {
        // Keep the draft when the backend cannot be reached.
      }
    }
    void restoreDraft();
    return () => controller.abort();
  }, []);

  // Save active studio results to localStorage for crash recovery
  useEffect(() => {
    if (batchResults && batchResults.length > 0 && currentScreen === "result") {
      try {
        localStorage.setItem(
          ACTIVE_DRAFT,
          JSON.stringify({ batchResults, targetLang: tgtLang })
        );
      } catch {
        // localStorage quota exceeded or disabled
      }
    }
  }, [batchResults, currentScreen, tgtLang]);

  const clearActiveDraft = () => {
    draftRecovery.current?.abort();
    setBatchResults([]);
    setCurrentBatchIndex(0);
    try {
      localStorage.removeItem(ACTIVE_DRAFT);
    } catch {
      // The webview can disable storage.
    }
  };

  // Helper for friendly log messages
  const addLog = (message: string, level: "info" | "error" | "success" = "info") => {
    setLogs((prev) => [
      ...prev,
      {
        id: Math.random().toString(),
        timestamp: new Date().toLocaleTimeString(),
        message,
        level,
      },
    ]);
  };

  // Handle Bulk File Addition
  const handleFilesSelect = (newFiles: File[]) => {
    setFiles((prev) => [...prev, ...newFiles]);
  };

  const handleFilesSet = (newFiles: File[]) => {
    setFiles(newFiles);
  };

  const handleFileRemove = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleClearAllFiles = () => {
    setFiles([]);
  };

  const [showSameLangModal, setShowSameLangModal] = useState(false);

  const isEn = lang === "en";

  useEffect(() => {
    if (connectionState !== "working" || currentScreen !== "process") return;
    const controller = new AbortController();
    const statusTimer = setInterval(async () => {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(2500)]);
        const response = await studioRequest("/api/translation-status", { signal });
        const status = await response.json();
        if (!controller.signal.aborted && !status.running) {
          setConnectionState("connected");
          setErrorMessage(isEn
            ? "The backend is idle. Retry to reload the saved progress."
            : "Backend sudah berhenti memproses. Coba lagi untuk memuat progres tersimpan.");
        }
      } catch {
        if (!controller.signal.aborted) {
          setConnectionState("offline");
          setErrorMessage(isEn ? "The translation backend is unreachable." : "Backend terjemahan tidak dapat dihubungi.");
        }
      }
    }, 3000);
    return () => {
      controller.abort();
      clearInterval(statusTimer);
    };
  }, [connectionState, currentScreen, isEn]);

  const handleStartTranslate = async (target = tgtLang, selectedFiles = files) => {
    if (preparationLock.current || runningTask.current || !selectedFiles.length) return;
    draftRecovery.current?.abort();
    preparationLock.current = true;
    setIsPreparing(true);
    try {
      const font = fontStyle !== "auto" ? fontStyle : settingsDraft.defaultFont || "auto";
      const newJob = await createJob(selectedFiles, srcLang, target, font);
      setTgtLang(target);
      setLogs([]);
      setElapsedSeconds(0);
      setBatchResults([]);
      await runJob(newJob);
    } catch (error) {
      console.error("Could not save the translation job", error);
      toast.error(isEn ? "Could not save the job." : "Pekerjaan gagal disimpan.");
    } finally {
      preparationLock.current = false;
      setIsPreparing(false);
    }
  };

  const runJob = async (initialJob: StudioJob, refresh = false) => {
    if (runningTask.current) return;
    cancelRequested.current = false;
    setJob(initialJob);
    setCurrentScreen("process");
    setIsFailed(false);
    setErrorMessage("");
    setConnectionState("connected");
    setShowSameLangModal(false);

    const run = async () => {
      try {
        let activeJob = refresh ? await loadJob(initialJob.id) : initialJob;
        setJob(activeJob);
        setBatchResults(activeJob.pages.flatMap(toBatchResult));
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => setElapsedSeconds((prev) => prev + 1), 1000);

        for (const [index, page] of activeJob.pages.entries()) {
          if (cancelRequested.current) return;
          if (page.result) continue;
          setCurrentFileIndex(index);
          setCurrentStageIndex(0);
          setCompletedStages(0);
          setDetectedLanguage(null);
          setSubProgressText(t.process.stage1);
          addLog(t.process.logProcessingPage(index + 1, page.name));

          const result = await translatePage(activeJob, index);
          if (!result || cancelRequested.current) return;
          activeJob = {
            ...activeJob,
            pages: activeJob.pages.map((item, pageIndex) => pageIndex === index ? { ...item, result } : item),
          };
          setJob(activeJob);
          setBatchResults(activeJob.pages.flatMap(toBatchResult));
          const outcomeMessage = result.outcome === "no_text"
            ? (isEn ? "No text found on this page." : "Tidak ada teks pada halaman ini.")
            : result.outcome === "typeset"
              ? (isEn ? "Same-language typesetting complete." : "Penataan teks dengan bahasa yang sama selesai.")
              : t.process.logPageSuccess(index + 1, result.bubbles.length);
          addLog(outcomeMessage, result.outcome === "no_text" ? "info" : "success");
        }

        addLog(t.process.logComplete, "success");
        setCurrentBatchIndex(0);
        setCurrentScreen("result");
      } catch (error) {
        if (cancelRequested.current) return;
        setShowSameLangModal(false);
        setIsFailed(true);
        const message = error instanceof Error ? error.message : String(error);
        setErrorType(error instanceof TypeError ? "backendDown" : message.startsWith("API_KEY:") ? "apiKeyError" : "generic");
        setErrorMessage(message.replace(/^API_KEY:/, ""));
        addLog(message.replace(/^API_KEY:/, ""), "error");
        if (error instanceof TypeError) {
          setConnectionState("checking");
          try {
            const response = await studioRequest("/api/translation-status", { signal: AbortSignal.timeout(2500) });
            const status = await response.json();
            setConnectionState(status.running ? "working" : "connected");
            setErrorMessage(status.running
              ? (isEn ? "Connection interrupted. The backend is still processing the page." : "Koneksi terputus. Backend masih memproses halaman.")
              : (isEn ? "Connection interrupted. Retry to reload the saved progress." : "Koneksi terputus. Coba lagi untuk memuat progres tersimpan."));
          } catch {
            setConnectionState("offline");
            setErrorMessage(isEn ? "The translation backend is unreachable." : "Backend terjemahan tidak dapat dihubungi.");
          }
        }
      } finally {
        if (timerRef.current) clearInterval(timerRef.current);
      }
    };

    const task = run();
    runningTask.current = task;
    try {
      await task;
    } finally {
      runningTask.current = null;
    }
  };

  const translatePage = async (activeJob: StudioJob, index: number) => {
    const body = new FormData();
    const fields = {
      job_id: activeJob.id,
      page_index: String(index),
      app_lang: lang,
      font: activeJob.font === "auto" ? "" : activeJob.font,
      service: settingsDraft.service,
      api_key: settingsDraft.apiKey,
      model_id: settingsDraft.modelId,
      endpoint_url: settingsDraft.endpointUrl,
      prompt_mode: settingsDraft.promptMode,
      custom_prompt: settingsDraft.customPrompt,
      glossary: settingsDraft.glossary && JSON.stringify(settingsDraft.glossary),
      confidence: settingsDraft.confidenceThreshold?.toString(),
      memory_mode: settingsDraft.memoryMode,
      text_case: settingsDraft.textCase,
      auto_cleanup: String(settingsDraft.autoCleanup ?? true),
    };
    for (const [key, value] of Object.entries(fields)) {
      if (value) body.append(key, value);
    }

    const terminal = await readTranslation(body, (event) => {
      if (event.type === "detected_lang" || event.type === "same_lang_pause") {
        setDetectedLanguage(event.detected_lang);
        if (event.type === "same_lang_pause" && !cancelRequested.current) setShowSameLangModal(true);
      } else if (event.type === "progress") {
        setCurrentStageIndex(event.stage);
        setSubProgressText(event.message);
        if (event.status === "completed") {
          setCompletedStages((previous) => Math.max(previous, event.stage + 1));
        }
        addLog(event.message, event.status === "completed" ? "success" : "info");
      } else if (event.type === "error" && event.stage !== undefined) {
        setCurrentStageIndex(event.stage);
      }
    });
    if (terminal.type === "error") {
      throw new Error((terminal.kind === "apiKeyError" ? "API_KEY:" : "") + terminal.error);
    }
    if (terminal.type === "cancelled") {
      setShowSameLangModal(false);
      if (!cancelRequested.current) {
        setCurrentScreen("home");
        toast.info(isEn ? "Translation cancelled." : "Terjemahan dibatalkan.");
      }
      return null;
    }
    return terminal.result;
  };

  // Live Text Re-render Editing
  const handleSaveEditedBubble = async (
    pageIdx: number,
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
  ) => {
    const targetItem = batchResults[pageIdx];
    if (!targetItem) return;

    const updatedBubbles = targetItem.bubbles.map((b) =>
      b.id === bubbleId
        ? {
            ...b,
            text_translated: newText,
            fontSize: newFontSize !== undefined ? newFontSize : b.fontSize,
            fontFamily: fontFamily !== undefined ? fontFamily : b.fontFamily,
            isBold: isBold !== undefined ? isBold : b.isBold,
            isItalic: isItalic !== undefined ? isItalic : b.isItalic,
            offset_x: offset_x !== undefined ? offset_x : b.offset_x,
            offset_y: offset_y !== undefined ? offset_y : b.offset_y,
            textColor: textColor !== undefined ? textColor : b.textColor,
            strokeColor: strokeColor !== undefined ? strokeColor : b.strokeColor,
            rotation: rotation !== undefined ? rotation : b.rotation,
          }
        : b
    );

    setIsReRendering(true);

    try {
      const res = await fetch(`${BACKEND_URL}/api/re-render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_url: targetItem.resultUrl,
          bubbles: updatedBubbles.map((b) => ({
            id: b.id,
            bbox: b.bbox,
            text_translated: b.text_translated,
            label: b.label || "text_bubble",
            font_size: b.fontSize,
            font_family: b.fontFamily,
            is_bold: b.isBold,
            is_italic: b.isItalic,
            offset_x: b.offset_x || 0,
            offset_y: b.offset_y || 0,
            text_color: b.textColor || null,
            stroke_color: b.strokeColor || null,
            rotation: b.rotation || 0,
          })),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const newUrl = `${BACKEND_URL}${data.updated_image_url}?t=${Date.now()}`;

        setBatchResults((prev) =>
          prev.map((item, idx) =>
            idx === pageIdx
              ? { ...item, resultUrl: newUrl, bubbles: updatedBubbles }
              : item
          )
        );

        toast.success(t.result.toastSaveEditedSuccess);
      } else {
        toast.error(t.result.toastRerenderFailed);
      }
    } catch {
      toast.error(t.result.toastRerenderNetworkError);
    } finally {
      setIsReRendering(false);
    }
  };

  const handleAddBubble = async (pageIdx: number) => {
    const targetItem = batchResults[pageIdx];
    if (!targetItem) return;

    const existingIds = targetItem.bubbles.map((b) => b.id);
    const newId = existingIds.length > 0 ? Math.max(...existingIds) + 1 : 0;

    const newBubble: BubbleItem = {
      id: newId,
      bbox: [120, 120, 320, 220],
      text_ocr: "",
      text_translated: "Teks terjemahan baru...",
    };

    const updatedBubbles = [...targetItem.bubbles, newBubble];
    setIsReRendering(true);

    try {
      const res = await fetch(`${BACKEND_URL}/api/re-render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_url: targetItem.resultUrl,
          bubbles: updatedBubbles.map((b) => ({
            id: b.id,
            bbox: b.bbox,
            text_translated: b.text_translated,
            label: b.label || "text_bubble",
            font_size: b.fontSize,
            font_family: b.fontFamily,
            is_bold: b.isBold,
            is_italic: b.isItalic,
            offset_x: b.offset_x || 0,
            offset_y: b.offset_y || 0,
            text_color: b.textColor || null,
            stroke_color: b.strokeColor || null,
            rotation: b.rotation || 0,
          })),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const newUrl = `${BACKEND_URL}${data.updated_image_url}?t=${Date.now()}`;
        setBatchResults((prev) =>
          prev.map((item, idx) =>
            idx === pageIdx ? { ...item, resultUrl: newUrl, bubbles: updatedBubbles } : item
          )
        );
        toast.success(lang === "en" ? "New speech bubble added!" : "Balon percakapan baru berhasil ditambahkan!");
      }
    } catch {
      toast.error(lang === "en" ? "Failed to add bubble." : "Gagal menambahkan balon.");
    } finally {
      setIsReRendering(false);
    }
  };

  const handleDeleteBubble = async (pageIdx: number, bubbleId: number) => {
    const targetItem = batchResults[pageIdx];
    if (!targetItem) return;

    const updatedBubbles = targetItem.bubbles.filter((b) => b.id !== bubbleId);
    setIsReRendering(true);

    try {
      const res = await fetch(`${BACKEND_URL}/api/re-render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_url: targetItem.resultUrl,
          bubbles: updatedBubbles.map((b) => ({
            id: b.id,
            bbox: b.bbox,
            text_translated: b.text_translated,
            label: b.label || "text_bubble",
            font_size: b.fontSize,
            font_family: b.fontFamily,
            is_bold: b.isBold,
            is_italic: b.isItalic,
            offset_x: b.offset_x || 0,
            offset_y: b.offset_y || 0,
            text_color: b.textColor || null,
            stroke_color: b.strokeColor || null,
            rotation: b.rotation || 0,
          })),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const newUrl = `${BACKEND_URL}${data.updated_image_url}?t=${Date.now()}`;
        setBatchResults((prev) =>
          prev.map((item, idx) =>
            idx === pageIdx ? { ...item, resultUrl: newUrl, bubbles: updatedBubbles } : item
          )
        );
        toast.success(lang === "en" ? "Speech bubble deleted!" : "Balon percakapan berhasil dihapus!");
      }
    } catch {
      toast.error(lang === "en" ? "Failed to delete bubble." : "Gagal menghapus balon.");
    } finally {
      setIsReRendering(false);
    }
  };

  const handleUpdateBubbleBBox = async (
    pageIdx: number,
    bubbleId: number,
    newBBox: [number, number, number, number]
  ) => {
    const targetItem = batchResults[pageIdx];
    if (!targetItem) return;

    // Optimistic local update (bbox already shown in SVG overlay in real-time)
    const updatedBubbles = targetItem.bubbles.map((b) =>
      b.id === bubbleId ? { ...b, bbox: newBBox } : b
    );

    setBatchResults((prev) =>
      prev.map((item, idx) =>
        idx === pageIdx ? { ...item, bubbles: updatedBubbles } : item
      )
    );

    try {
      const res = await fetch(`${BACKEND_URL}/api/re-render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_url: targetItem.resultUrl,
          bubbles: updatedBubbles.map((b) => ({
            id: b.id,
            bbox: b.bbox,
            text_translated: b.text_translated,
            label: b.label || "text_bubble",
            font_size: b.fontSize,
            font_family: b.fontFamily,
            is_bold: b.isBold,
            is_italic: b.isItalic,
            offset_x: b.offset_x || 0,
            offset_y: b.offset_y || 0,
            text_color: b.textColor || null,
            stroke_color: b.strokeColor || null,
            rotation: b.rotation || 0,
          })),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const newUrl = `${BACKEND_URL}${data.updated_image_url}?t=${Date.now()}`;
        const fittedSizes: Record<number, number> = data.fitted_font_sizes || {};

        setBatchResults((prev) =>
          prev.map((item, idx) => {
            if (idx !== pageIdx) return item;
            // Persist fitted font sizes returned by backend
            const newBubbles = item.bubbles.map((b) =>
              fittedSizes[b.id] !== undefined
                ? { ...b, fontSize: fittedSizes[b.id] }
                : b
            );
            return { ...item, resultUrl: newUrl, bubbles: newBubbles };
          })
        );
      }
    } catch {
      // Ignore network errors during drag-end — bbox is already updated locally
    }
  };

  const handleReinpaintBubble = async (pageIdx: number, bubbleId: number) => {
    const targetItem = batchResults[pageIdx];
    if (!targetItem) return;
    setIsReRendering(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/re-inpaint-bubble`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_url: targetItem.resultUrl,
          bubble_id: bubbleId,
          bubbles: targetItem.bubbles.map((b) => ({
            id: b.id,
            bbox: b.bbox,
            text_translated: b.text_translated,
            font_size: b.fontSize,
            font_family: b.fontFamily,
            is_bold: b.isBold,
            is_italic: b.isItalic,
            offset_x: b.offset_x || 0,
            offset_y: b.offset_y || 0,
            text_color: b.textColor || null,
            stroke_color: b.strokeColor || null,
          })),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const newUrl = `${BACKEND_URL}${data.updated_image_url}?t=${Date.now()}`;
        setBatchResults((prev) =>
          prev.map((item, idx) =>
            idx === pageIdx ? { ...item, resultUrl: newUrl } : item
          )
        );
        toast.success(t.result.toastReinpaintSuccess);
      } else {
        toast.error(t.result.toastReinpaintError);
      }
    } catch {
      toast.error(t.result.toastRerenderNetworkError);
    } finally {
      setIsReRendering(false);
    }
  };

  const stopJob = async () => {
    const task = runningTask.current;
    if (!task || cancelRequested.current) return;
    cancelRequested.current = true;
    setIsCancelling(true);
    setShowSameLangModal(false);
    try {
      await studioRequest("/api/cancel", { method: "POST", signal: AbortSignal.timeout(3000) });
      await task;
    } catch (error) {
      cancelRequested.current = false;
      throw error;
    } finally {
      setIsCancelling(false);
    }
  };

  const handleCancelProcess = async (deleteJob = false) => {
    if (isCancelling) return;
    try {
      await stopJob();
      if (deleteJob && job) {
        await studioRequest(`/api/jobs/${job.id}`, { method: "DELETE" });
        setJob(null);
        setFiles([]);
      }
      setCurrentScreen("home");
      setIsFailed(false);
    } catch {
      toast.error(isEn ? "Could not stop the translation. Check the backend connection." : "Terjemahan gagal dihentikan. Periksa koneksi backend.");
    }
  };

  const handleOpenJob = async (id: string, resume: boolean) => {
    const saved = await loadJob(id);
    draftRecovery.current?.abort();
    setJob(saved);
    setFiles([]);
    setSrcLang(saved.source);
    setTgtLang(saved.target);
    setElapsedSeconds(0);
    setLogs([]);
    if (resume) {
      await runJob(saved);
    } else {
      setBatchResults(saved.pages.flatMap(toBatchResult));
      setCurrentBatchIndex(0);
      setCurrentScreen("result");
    }
  };

  const handleReTranslateLanguage = async (newTargetLang: string) => {
    try {
      const pausedJob = showSameLangModal ? job : null;
      await stopJob();
      const originals = job
        ? await Promise.all(job.pages.map(async (page, index) => {
            const response = await fetch(sourceUrl(job.id, index));
            if (!response.ok) throw new Error();
            const blob = await response.blob();
            return Object.assign(new File([blob], page.name, { type: blob.type }), {
              archive: page.archive ?? undefined,
            });
          }))
        : files;
      if (!originals.length) throw new Error();
      if (pausedJob && !pausedJob.pages.some((page) => page.result)) {
        await studioRequest(`/api/jobs/${pausedJob.id}`, { method: "DELETE" });
      }
      await handleStartTranslate(newTargetLang, originals);
    } catch {
      toast.error(isEn ? "Could not start again with the selected language." : "Gagal memulai ulang dengan bahasa yang dipilih.");
      setCurrentScreen("home");
    }
  };

  const goHome = () => {
    setFiles([]);
    setJob(null);
    setIsReRendering(false);
    clearActiveDraft();
    setCurrentScreen("home");
  };

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open], [data-settings-dialog]")) return;
      if (isLogModalOpen) {
        setIsLogModalOpen(false);
      } else if (currentScreen === "result" && !isReRendering) {
        goHome();
      }
    };
    // Dialogs handle Escape first during propagation.
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  });

  return (
    <AppShell
      currentScreen={currentScreen}
      settingsDraft={settingsDraft}
      onSaveSettings={handleSaveSettings}
      onCacheCleared={() => { if (!job && currentScreen === "result") goHome(); }}
      deviceSpecs={deviceSpecs}
    >
      <Toaster position="bottom-right" />

      {/* Screen 1: Beranda */}
      {currentScreen === "home" && (
        <HomeScreen
          files={files}
          onFilesSelect={handleFilesSelect}
          onFilesSet={handleFilesSet}
          onFileRemove={handleFileRemove}
          onClearAllFiles={handleClearAllFiles}
          srcLang={srcLang}
          tgtLang={tgtLang}
          onChangeSrc={setSrcLang}
          onChangeTgt={setTgtLang}
          fontStyle={fontStyle}
          onChangeFontStyle={setFontStyle}
          onSubmit={() => void handleStartTranslate()}
          isPreparing={isPreparing}
          onOpenJob={handleOpenJob}
          onRestoreProject={(restoredBatch) => {
            setJob(null);
            setBatchResults(restoredBatch);
            setCurrentBatchIndex(0);
            setCurrentScreen("result");
            toast.success(t.result.toastLoadProjectSuccess);
          }}
        />
      )}

      {/* Screen 2: Proses */}
      {currentScreen === "process" && job && (
        <ProcessScreen
          pages={job.pages}
          jobId={job.id}
          currentFileIndex={currentFileIndex}
          srcLang={detectedLanguage || job.source}
          tgtLang={job.target}
          completedStages={completedStages}
          connectionState={connectionState}
          isCancelling={isCancelling}
          elapsedSeconds={elapsedSeconds}
          currentStageIndex={currentStageIndex}
          subProgressText={subProgressText}
          logs={logs}
          isFailed={isFailed}
          errorType={errorType}
          errorMessage={errorMessage}
          onRetryStage={() => void runJob(job, true)}
          onCancelProcess={() => void handleCancelProcess()}
          showSameLangModal={showSameLangModal}
          onConfirmSameLangTypesetting={async () => {
            try {
              await studioRequest("/api/confirm-same-lang", { method: "POST" });
              setShowSameLangModal(false);
            } catch {
              toast.error(isEn ? "Could not reach the backend." : "Backend tidak dapat dihubungi.");
            }
          }}
          onChangeTargetLanguage={(newLang) => {
            if (newLang) void handleReTranslateLanguage(newLang);
          }}
          onCancelAndDeleteUpload={() => void handleCancelProcess(true)}
        />
      )}

      {/* Screen 3: Hasil */}
      {currentScreen === "result" && (
        <ResultScreen
          batchResults={batchResults}
          currentBatchIndex={currentBatchIndex}
          onSelectBatchIndex={setCurrentBatchIndex}
          onSaveEditedBubble={handleSaveEditedBubble}
          onReinpaintBubble={handleReinpaintBubble}
          onAddBubble={handleAddBubble}
          onDeleteBubble={handleDeleteBubble}
          onUpdateBubbleBBox={handleUpdateBubbleBBox}
          onUpdateBatchResult={(pageIdx, updates) => {
            setBatchResults((prev) =>
              prev.map((item, idx) => (idx === pageIdx ? { ...item, ...updates } : item))
            );
          }}
          onReorderPages={(newBatch) => setBatchResults(newBatch)}
          isReRendering={isReRendering}
          targetLang={tgtLang}
          onReTranslateLanguage={handleReTranslateLanguage}
          onTranslateAnother={goHome}
          onRestoreProject={(restoredBatch) => {
            setJob(null);
            setBatchResults(restoredBatch);
            setCurrentBatchIndex(0);
            setCurrentScreen("result");
            toast.success(t.result.toastLoadProjectSuccess);
          }}
          onOpenLogSheet={() => setIsLogModalOpen(true)}
        />
      )}

      {/* Log Console Modal Sheet */}
      <AnimatePresence>
        {isLogModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsLogModalOpen(false)}
              className="absolute inset-0 bg-[#0E0D16]/60 backdrop-blur-xs"
            />

            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-3xl bg-[var(--surface)] border border-[var(--border)] rounded-[20px] shadow-2xl p-6 z-10 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <h3 className="text-[16px] font-bold text-[var(--fg)]">
                  {lang === "en" ? "Process Console & Log Details" : "Konsol & Rincian Log Proses"}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsLogModalOpen(false)}
                  className="px-3 py-1.5 rounded-[8px] bg-[var(--surface-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)] text-[12px] font-semibold transition-all"
                >
                  {lang === "en" ? "Close" : "Tutup"}
                </button>
              </div>

              <DetailLog logs={logs} isOpen={true} onToggle={() => { }} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}
