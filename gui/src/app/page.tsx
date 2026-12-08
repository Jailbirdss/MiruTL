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
import { COPY, FRIENDLY_LOG_MESSAGES } from "@/lib/copy";
import { useI18n } from "@/lib/i18n";
import { motion, AnimatePresence } from "framer-motion";
import { loadApiSettings, saveApiSettings } from "@/lib/api-settings";

const BACKEND_URL = "http://127.0.0.1:8000";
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
  const [files, setFiles] = useState<File[]>([]);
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
    appLanguage: "id",
  });

  // Process Execution State
  const [currentStageIndex, setCurrentStageIndex] = useState(0); // 0..4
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

    let parsedGlossary: Record<string, string> = { "Sensei": "Guru", "Onii-chan": "Kakak" };
    try {
      if (savedGlossary) parsedGlossary = JSON.parse(savedGlossary);
    } catch {
      // ignore
    }

    setSettingsDraft({
      ...apiSettings,
      customPrompt: savedCustomPrompt || "",
      promptMode: (savedPromptMode as any) || "v2_universal",
      processingDevice: savedDevice || "auto",
      appLanguage: savedAppLang || "id",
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
    localStorage.setItem("manga_translator_custom_prompt", newSettings.customPrompt);
    localStorage.setItem("manga_translator_prompt_mode", newSettings.promptMode || "v2_universal");
    localStorage.setItem("manga_translator_device", newSettings.processingDevice);
    localStorage.setItem("manga_translator_app_lang", newSettings.appLanguage);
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
    toast.success(COPY.settings.toastSaveSuccess);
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

  // Start Batch Translation Process
  const handleStartTranslate = async (overrideConfirmSameLang: boolean = false) => {
    if (files.length === 0) return;
    draftRecovery.current?.abort();

    // Check if source language equals target language (e.g. ko -> ko, jp -> jp)
    if (!overrideConfirmSameLang && srcLang.toLowerCase() === tgtLang.toLowerCase() && srcLang !== "auto") {
      setShowSameLangModal(true);
      return;
    }

    setShowSameLangModal(false);
    setCurrentScreen("process");
    setIsFailed(false);
    setErrorMessage("");
    setCurrentFileIndex(0);
    setBatchResults([]);
    setCurrentStageIndex(0);
    setSubProgressText(t.process.stage1);
    setElapsedSeconds(0);

    setLogs([
      {
        id: "1",
        timestamp: new Date().toLocaleTimeString(),
        message: t.process.logStartBatch(files.length),
        level: "info",
      },
    ]);

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    await processBatchQueue();
  };

  const processBatchQueue = async (overrideTgtLang?: string) => {
    const resultsAcc: BatchResultItem[] = [];

    for (let i = 0; i < files.length; i++) {
      setCurrentFileIndex(i);
      const file = files[i];

      addLog(t.process.logProcessingPage(i + 1, file.name));

      try {
        const resultItem = await processSingleImage(file, i, overrideTgtLang);
        resultsAcc.push(resultItem);
        setBatchResults([...resultsAcc]);
      } catch (err: any) {
        if (err?.type === "cancelled") {
          // User-initiated cancel confirmed by backend — go back to home silently
          if (timerRef.current) clearInterval(timerRef.current);
          setCurrentScreen("home");
          toast.info(settingsDraft.appLanguage === "en" ? "Translation process cancelled." : "Proses terjemahan berhasil dibatalkan.");
          return;
        }

        if (timerRef.current) clearInterval(timerRef.current);
        setIsFailed(true);
        let type: ErrorType = err.type || "generic";
        let msg = err.message || (settingsDraft.appLanguage === "en" ? "An issue occurred while processing the image." : "Terjadi kendala saat memproses gambar.");

        if (err?.message?.includes("Failed to fetch") || err?.name === "TypeError") {
          type = "backendDown";
          msg = settingsDraft.appLanguage === "en"
            ? "Python backend server is offline or unreachable at http://127.0.0.1:8000. Please run 'python run_gui.py' in terminal."
            : "Server Python backend belum aktif di http://127.0.0.1:8000. Silakan jalankan 'python run_gui.py' di terminal.";
        }

        setErrorType(type);
        setErrorMessage(msg);
        return;
      }
    }

    if (timerRef.current) clearInterval(timerRef.current);
    addLog(t.process.logComplete, "success");
    setCurrentBatchIndex(0);
    setCurrentScreen("result");
  };

  const processSingleImage = async (file: File, pageIdx: number, overrideTgtLang?: string): Promise<BatchResultItem> => {
    const targetToUse = overrideTgtLang || tgtLang;

    setCurrentStageIndex(0);
    setSubProgressText(t.process.stage1);
    addLog(t.process.logDetecting);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("original_filename", file.name);
    formData.append("lang", srcLang);
    formData.append("target", targetToUse);
    formData.append("app_lang", lang);

    // Font selection: home screen dropdown override, or defaultFont from settings
    const fontToUse = fontStyle !== "auto" ? fontStyle : (settingsDraft.defaultFont && settingsDraft.defaultFont !== "auto" ? settingsDraft.defaultFont : null);
    if (fontToUse) formData.append("font", fontToUse);

    // Provider routing params
    formData.append("service", settingsDraft.service || "openrouter");
    if (settingsDraft.apiKey) formData.append("api_key", settingsDraft.apiKey);
    if (settingsDraft.modelId) formData.append("model_id", settingsDraft.modelId);
    if (settingsDraft.endpointUrl) formData.append("endpoint_url", settingsDraft.endpointUrl);
    formData.append("prompt_mode", settingsDraft.promptMode || "v2_universal");
    if (settingsDraft.customPrompt) formData.append("custom_prompt", settingsDraft.customPrompt);

    // Additional params
    if (settingsDraft.glossary && Object.keys(settingsDraft.glossary).length > 0) {
      formData.append("glossary", JSON.stringify(settingsDraft.glossary));
    }
    if (settingsDraft.confidenceThreshold) {
      formData.append("confidence", settingsDraft.confidenceThreshold.toString());
    }
    if (settingsDraft.processingDevice) {
      formData.append("processing_device", settingsDraft.processingDevice);
    }
    if (settingsDraft.memoryMode) {
      formData.append("memory_mode", settingsDraft.memoryMode);
    }
    if (settingsDraft.textCase) {
      formData.append("text_case", settingsDraft.textCase);
    }

    try {
      const response = await fetch(`${BACKEND_URL}/api/translate-stream`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({ detail: "Gagal memproses gambar." }));
        let type: ErrorType = "generic";
        if (response.status === 401 || response.status === 403) type = "apiKeyError";
        throw { type, message: errData.detail || "Terjadi kesalahan pada server." };
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let finalResultData: any = null;
      let streamError: string | null = null;
      let isCancelled = false;
      let cancelMsg = "";

      const stageLabels = [
        t.process.stage1,
        t.process.stage2,
        t.process.stage3,
        t.process.stage4,
        t.process.stage5,
      ];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith("data: ")) {
            let evt: any = null;
            try {
              evt = JSON.parse(trimmed.replace(/^data:\s*/, ""));
            } catch {
              // Ignore invalid JSON chunk
              continue;
            }

            if (evt) {
              if (evt.type === "detected_lang" && evt.detected_lang) {
                const detected = evt.detected_lang.toLowerCase();
                setSrcLang(detected);
              } else if (evt.type === "same_lang_pause" && evt.detected_lang) {
                const detected = evt.detected_lang.toLowerCase();
                setSrcLang(detected);
                setShowSameLangModal(true);
              } else if (evt.type === "progress") {
                if (evt.stage !== undefined && evt.stage >= 0 && evt.stage <= 4) {
                  setCurrentStageIndex(evt.stage);
                  if (stageLabels[evt.stage]) {
                    setSubProgressText(stageLabels[evt.stage]);
                  }
                }
                if (evt.message) {
                  addLog(evt.message, evt.status === "completed" ? "success" : "info");
                }
              } else if (evt.type === "result") {
                finalResultData = evt.result;
              } else if (evt.type === "cancelled") {
                isCancelled = true;
                cancelMsg = evt.message || "Proses dibatalkan.";
              } else if (evt.type === "error") {
                streamError = evt.error;
              }
            }
          }
        }

        if (isCancelled) {
          throw { type: "cancelled", message: cancelMsg };
        }
      }

      if (streamError) {
        throw { type: "generic", message: streamError };
      }

      if (!finalResultData) {
        throw { type: "generic", message: "Gagal menerima hasil dari server." };
      }

      addLog(t.process.logPageSuccess(pageIdx + 1, finalResultData.bubble_count || 0), "success");

      return {
        pageIndex: pageIdx,
        fileName: file.name,
        zipOriginName: (file as any).zipOriginName || undefined,
        originalUrl: finalResultData.original_image_url
          ? `${BACKEND_URL}${finalResultData.original_image_url}`
          : originalFromLegacyDraft(finalResultData.result_image_url) || URL.createObjectURL(file),
        resultUrl: `${BACKEND_URL}${finalResultData.result_image_url}?t=${Date.now()}`,
        bubbles: (finalResultData.bubbles || []).map((b: any, idx: number) => ({
          id: b.id !== undefined ? b.id : idx,
          bbox: b.bbox || [0, 0, 0, 0],
          text_ocr: b.text_ocr || "",
          text_translated: b.text_translated || "",
          label: b.label || "text_bubble",
          fontSize: b.font_size || undefined,
          fontFamily: b.font_family || undefined,
          isBold: b.is_bold || false,
          isItalic: b.is_italic || false,
          textColor: b.text_color || undefined,
          strokeColor: b.stroke_color || undefined,
          rotation: b.rotation || 0,
        })),
      };
    } catch (err: any) {
      if (err?.type === "cancelled") {
        // Pipeline cancelled cleanly by user — re-throw with cancelled type so processBatchQueue handles it
        throw err;
      }
      throw err;
    }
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
        toast.success(settingsDraft.appLanguage === "en" ? "New speech bubble added!" : "Balon percakapan baru berhasil ditambahkan!");
      }
    } catch {
      toast.error(settingsDraft.appLanguage === "en" ? "Failed to add bubble." : "Gagal menambahkan balon.");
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
        toast.success(settingsDraft.appLanguage === "en" ? "Speech bubble deleted!" : "Balon percakapan berhasil dihapus!");
      }
    } catch {
      toast.error(settingsDraft.appLanguage === "en" ? "Failed to delete bubble." : "Gagal menghapus balon.");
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

  // Handle Backend Cancellation
  const handleCancelProcess = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    try {
      await fetch(`${BACKEND_URL}/api/cancel`, { method: "POST" });
    } catch {
      // Server down
    }
    clearActiveDraft();
    setCurrentScreen("home");
    setIsFailed(false);
    toast.info(settingsDraft.appLanguage === "en" ? "Translation process cancelled." : "Proses terjemahan berhasil dibatalkan.");
  };

  const handleReTranslateLanguage = (newTargetLang: string) => {
    if (!files || files.length === 0) {
      toast.error(settingsDraft.appLanguage === "en" ? "Original files not available for re-translation." : "Berkas asli tidak ditemukan untuk diterjemahkan ulang.");
      return;
    }
    setTgtLang(newTargetLang);
    setCurrentScreen("process");
    setElapsedSeconds(0);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    processBatchQueue(newTargetLang);
  };

  return (
    <AppShell
      currentScreen={currentScreen}
      settingsDraft={settingsDraft}
      onSaveSettings={handleSaveSettings}
      onCacheCleared={() => {
        clearActiveDraft();
        setCurrentScreen("home");
      }}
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
          onSubmit={handleStartTranslate}
          onRestoreProject={(restoredBatch) => {
            setBatchResults(restoredBatch);
            setCurrentBatchIndex(0);
            setCurrentScreen("result");
            toast.success(t.result.toastLoadProjectSuccess);
          }}
        />
      )}

      {/* Screen 2: Proses */}
      {currentScreen === "process" && (
        <ProcessScreen
          files={files}
          currentFileIndex={currentFileIndex}
          srcLang={srcLang}
          tgtLang={tgtLang}
          elapsedSeconds={elapsedSeconds}
          currentStageIndex={currentStageIndex}
          subProgressText={subProgressText}
          logs={logs}
          isFailed={isFailed}
          errorType={errorType}
          errorMessage={errorMessage}
          onRetryStage={processBatchQueue}
          onCancelProcess={handleCancelProcess}
          showSameLangModal={showSameLangModal}
          onConfirmSameLangTypesetting={async () => {
            setShowSameLangModal(false);
            fetch(`${BACKEND_URL}/api/confirm-same-lang`, { method: "POST" }).catch(() => {});
          }}
          onChangeTargetLanguage={(newLang) => {
            setShowSameLangModal(false);
            if (newLang) {
              setTgtLang(newLang);
              processBatchQueue(newLang);
            } else {
              setCurrentScreen("home");
            }
          }}
          onCancelAndDeleteUpload={() => {
            setShowSameLangModal(false);
            handleCancelProcess();
            setFiles([]);
          }}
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
          onTranslateAnother={() => {
            setFiles([]);
            setIsReRendering(false);
            clearActiveDraft();
            setCurrentScreen("home");
          }}
          onRestoreProject={(restoredBatch) => {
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
                  {settingsDraft.appLanguage === "en" ? "Process Console & Log Details" : "Konsol & Rincian Log Proses"}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsLogModalOpen(false)}
                  className="px-3 py-1.5 rounded-[8px] bg-[var(--surface-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)] text-[12px] font-semibold transition-all"
                >
                  {settingsDraft.appLanguage === "en" ? "Close" : "Tutup"}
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
