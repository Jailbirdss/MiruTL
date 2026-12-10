"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useTheme } from "next-themes";
import { motion, AnimatePresence } from "framer-motion";
import { languagePreference, useI18n, type LanguagePreference } from "@/lib/i18n";
import { CustomSelect, type SelectGroup, type SelectOption } from "@/components/ui/custom-select";
import { duration, ease } from "@/lib/motion";
import type { ProviderPreset } from "@/lib/api-settings";
import { BACKEND_URL } from "@/lib/studio-jobs";
import { donationLinks } from "@/lib/support-links";
import {
  X,
  Key,
  Globe,
  Heart,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Clipboard,
  Loader2,
  Zap,
  Sun,
  Moon,
  Monitor,
  Server,
  Sparkles,
  Info,
  ExternalLink,
  Code2,
  MessageSquareCode,
  Trash2,
  Leaf,
  Upload,
  Type
} from "lucide-react";

import { toast } from "sonner";

export interface DeviceSpecs {
  device: string;
  gpu_name: string;
  vram_gb: number;
  ram_gb?: number;
  cuda_version: string;
  cpu_count: number;
  cpu_model?: string;
  os_name: string;
  python_version: string;
}

export interface SettingsDraft {
  service: string;
  apiKey: string;
  modelId: string;
  endpointUrl: string;
  customPrompt: string;
  processingDevice: string;
  appLanguage: LanguagePreference;
  memoryMode?: string;
  autoCleanup?: boolean;
  defaultFont?: string;
  textCase?: string;
  promptMode?: "v2_universal" | "v1_legacy" | "custom";
  confidenceThreshold?: number;
  providerConfigs?: Record<string, ProviderPreset>;
  glossary?: Record<string, string>;
}

interface SettingsSheetProps {
  onOpenApiGuide: () => void;
  onOpenWorkspaceTour?: () => void;
  onCacheCleared: () => void;
  isProcessing: boolean;
  isOpen: boolean;
  onClose: (saved: boolean, unsavedDraft?: SettingsDraft) => void;
  initialSettings: SettingsDraft;
  onSaveSettings: (settings: SettingsDraft) => void;
  deviceSpecs?: DeviceSpecs | null;
  reopenDraft?: SettingsDraft | null;
  initialTab?: "services" | "appearance" | "device" | "glossary" | "about";
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  onOpenApiGuide,
  onOpenWorkspaceTour,
  onCacheCleared,
  isProcessing,
  isOpen,
  onClose,
  initialSettings,
  onSaveSettings,
  deviceSpecs,
  reopenDraft,
  initialTab = "services",
}) => {
  const { theme, setTheme } = useTheme();
  const { t, lang, setLang } = useI18n();
  const isEn = lang === "en";

  const [activeTab, setActiveTab] = useState<"services" | "appearance" | "device" | "glossary" | "about">(initialTab);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const [service, setService] = useState(initialSettings.service || "openrouter");
  const [apiKey, setApiKey] = useState(initialSettings.apiKey || "");
  const [showKey, setShowKey] = useState(false);
  const [modelId, setModelId] = useState(initialSettings.modelId || "");
  const [endpointUrl, setEndpointUrl] = useState(initialSettings.endpointUrl || "");
  const [customPrompt, setCustomPrompt] = useState(initialSettings.customPrompt || "");
  const [promptMode, setPromptMode] = useState<"v2_universal" | "v1_legacy" | "custom">(initialSettings.promptMode || "v2_universal");
  const [processingDevice, setProcessingDevice] = useState(initialSettings.processingDevice || "auto");
  const [appLanguage, setAppLanguage] = useState(initialSettings.appLanguage);
  const [memoryMode, setMemoryMode] = useState(initialSettings.memoryMode || "warm");
  const [defaultFont, setDefaultFont] = useState(initialSettings.defaultFont || "auto");
  const [textCase, setTextCase] = useState(initialSettings.textCase || "uppercase");
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(initialSettings.confidenceThreshold || 0.45);
  const [isUnloading, setIsUnloading] = useState(false);

  // Glosarium State
  const [glossaryItems, setGlossaryItems] = useState<Record<string, string>>(initialSettings.glossary ?? {});
  const [newOrigTerm, setNewOrigTerm] = useState("");
  const [newTransTerm, setNewTransTerm] = useState("");

  const [customFonts, setCustomFonts] = useState<Array<{ name: string; file: string; url: string; is_custom: boolean }>>([]);
  const [isUploadingFont, setIsUploadingFont] = useState(false);

  const fetchFontsList = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/fonts/list`);
      if (res.ok) {
        const data = await res.json();
        setCustomFonts(data.fonts || []);
      }
    } catch {
      // Backend offline
    }
  };

  const [autoCleanup, setAutoCleanup] = useState(initialSettings.autoCleanup ?? true);
  useEffect(() => {
    if (isOpen) setAutoCleanup(reopenDraft?.autoCleanup ?? initialSettings.autoCleanup ?? true);
  }, [isOpen, reopenDraft, initialSettings.autoCleanup]);

  const [isCleaningCache, setIsCleaningCache] = useState(false);

  const handleCleanupTempCache = async () => {
    setIsCleaningCache(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/cleanup-cache`, { method: "POST" });
      if (res.ok) {
        onCacheCleared();
        toast.success(isEn ? "Temporary image & JSON cache cleared successfully!" : "Cache temporary gambar & JSON berhasil dibersihkan!");
      } else {
        toast.error(isEn ? "Failed to clear cache." : "Gagal membersihkan cache temporary.");
      }
    } catch {
      toast.error(isEn ? "Failed to connect to backend server." : "Gagal terhubung ke server backend.");
    } finally {
      setIsCleaningCache(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchFontsList();
    }
  }, [isOpen]);

  const handleFontFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedExts = [".ttf", ".otf", ".woff", ".woff2"];
    const fileName = file.name.toLowerCase();
    const isValidFont = allowedExts.some((ext) => fileName.endsWith(ext));

    if (!isValidFont) {
      toast.error(
        isEn
          ? "Only font files (.TTF, .OTF, .WOFF, .WOFF2) are supported!"
          : "Hanya berkas font (.TTF, .OTF, .WOFF, .WOFF2) yang didukung!"
      );
      if (e.target) e.target.value = "";
      return;
    }

    setIsUploadingFont(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${BACKEND_URL}/api/fonts/upload`, {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        setCustomFonts(data.fonts || []);
        toast.success(isEn ? `Font '${file.name}' imported successfully!` : `Font '${file.name}' berhasil diimpor!`);
      } else {
        toast.error(isEn ? "Failed to upload custom font." : "Gagal mengunggah font custom.");
      }
    } catch {
      toast.error(isEn ? "Server error during font upload." : "Gagal terhubung ke server backend.");
    } finally {
      setIsUploadingFont(false);
      if (e.target) e.target.value = "";
    }
  };

  const handleDeleteCustomFont = async (fileName: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/fonts/${fileName}`, { method: "DELETE" });
      if (res.ok) {
        const data = await res.json();
        setCustomFonts(data.fonts || []);
        toast.success(isEn ? "Custom font removed." : "Font custom berhasil dihapus.");
      }
    } catch {
      toast.error(isEn ? "Failed to delete font." : "Gagal menghapus font.");
    }
  };

  const handleAddGlossaryItem = () => {
    if (!newOrigTerm.trim() || !newTransTerm.trim()) return;
    setGlossaryItems((prev) => ({ ...prev, [newOrigTerm.trim()]: newTransTerm.trim() }));
    setNewOrigTerm("");
    setNewTransTerm("");
  };

  const handleRemoveGlossaryItem = (key: string) => {
    setGlossaryItems((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  // Preset Memori Per-Provider
  const [providerConfigs, setProviderConfigs] = useState<Record<string, ProviderPreset>>(
    initialSettings.providerConfigs || {
      [initialSettings.service || "openrouter"]: {
        apiKey: initialSettings.apiKey || "",
        modelId: initialSettings.modelId || "",
        endpointUrl: initialSettings.endpointUrl || "",
      },
    }
  );

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "success">("idle");
  const [testStatus, setTestStatus] = useState<"idle" | "testing" | "success" | "failed">("idle");
  const [testMessage, setTestMessage] = useState("");
  const activeKeyTest = useRef<AbortController | null>(null);

  useEffect(() => {
    if (saveStatus === "success") toast.success(t.settings.toastSaveSuccess);
  }, [saveStatus, t.settings.toastSaveSuccess]);

  useEffect(() => {
    setTestStatus("idle");
    setTestMessage("");
    return () => activeKeyTest.current?.abort();
  }, [isOpen, service, apiKey, modelId, endpointUrl]);

  const originalRef = useRef<SettingsDraft>(initialSettings);

  useEffect(() => {
    if (isOpen) {
      const source = reopenDraft || initialSettings;
      originalRef.current = initialSettings;
      setService(source.service || "openrouter");
      setApiKey(source.apiKey || "");
      setModelId(source.modelId || "");
      setEndpointUrl(source.endpointUrl || "");
      setCustomPrompt(source.customPrompt || "");
      setPromptMode(source.promptMode || "v2_universal");
      setProcessingDevice(source.processingDevice || "auto");
      setAppLanguage(source.appLanguage);
      setMemoryMode(source.memoryMode || "warm");
      setDefaultFont(source.defaultFont || "auto");
      setTextCase(source.textCase || "uppercase");
      setConfidenceThreshold(source.confidenceThreshold || 0.45);
      setGlossaryItems(source.glossary ?? {});
      setProviderConfigs(
        source.providerConfigs || {
          [source.service || "openrouter"]: {
            apiKey: source.apiKey || "",
            modelId: source.modelId || "",
            endpointUrl: source.endpointUrl || "",
          },
        }
      );
      setSaveStatus("idle");
      setTestStatus("idle");
      setTestMessage("");
    }
  }, [isOpen, initialSettings, reopenDraft]);

  const handleServiceChange = (newService: string) => {
    const updatedConfigs = {
      ...providerConfigs,
      [service]: {
        apiKey: apiKey.trim(),
        modelId: modelId.trim(),
        endpointUrl: endpointUrl.trim(),
      },
    };
    setProviderConfigs(updatedConfigs);

    const targetPreset = updatedConfigs[newService] || { apiKey: "", modelId: "", endpointUrl: "" };

    setService(newService);
    setApiKey(targetPreset.apiKey || "");
    setModelId(targetPreset.modelId || "");
    setEndpointUrl(targetPreset.endpointUrl || "");
    setTestStatus("idle");
    setTestMessage("");
  };

  const handleTestKey = async () => {
    activeKeyTest.current?.abort();
    const controller = new AbortController();
    activeKeyTest.current = controller;
    setTestStatus("testing");
    setTestMessage("");
    try {
      const res = await fetch(`${BACKEND_URL}/api/test-key`, {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service,
          api_key: apiKey.trim(),
          model_id: modelId.trim(),
          endpoint_url: endpointUrl.trim(),
          app_lang: lang,
        }),
      });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (res.ok && data.status === "success") {
        setTestStatus("success");
        setTestMessage(t.settings.testSuccess);
      } else {
        setTestStatus("failed");
        setTestMessage(typeof data.message === "string" ? data.message : t.settings.testFailed);
      }
    } catch {
      if (controller.signal.aborted) return;
      setTestStatus("failed");
      setTestMessage(t.settings.serverOfflineError);
    }
  };

  const handlePasteKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setApiKey(text.trim());
        toast.info(isEn ? "Key pasted from clipboard." : "API key ditempel dari clipboard.");
      }
    } catch {
      // Permission denied
    }
  };

  const handleAppLanguageChange = (newLang: string) => {
    setAppLanguage(languagePreference(newLang));
  };

  const getDraft = (): SettingsDraft => {
    const preset = { apiKey: apiKey.trim(), modelId: modelId.trim(), endpointUrl: endpointUrl.trim() };
    return {
      service,
      ...preset,
      customPrompt: customPrompt.trim(),
      promptMode,
      processingDevice,
      appLanguage,
      memoryMode,
      autoCleanup,
      defaultFont,
      textCase,
      confidenceThreshold,
      providerConfigs: { ...providerConfigs, [service]: preset },
      glossary: glossaryItems,
    };
  };

  const handleSave = () => {
    const currentDraft = getDraft();
    setSaveStatus("saving");
    setLang(currentDraft.appLanguage);
    setTimeout(() => {
      onSaveSettings(currentDraft);
      setSaveStatus("success");
      setTimeout(() => {
        onClose(true);
      }, 700);
    }, 400);
  };

  const handleUnloadMemoryNow = async () => {
    setIsUnloading(true);
    try {
      const res = await fetch("http://127.0.0.1:8000/api/unload-models", { method: "POST" });
      if (res.ok) {
        toast.success(t.settings.toastUnloadSuccess);
      }
    } catch {
      toast.error(t.settings.serverOfflineError);
    } finally {
      setIsUnloading(false);
    }
  };

  const handleAttemptClose = () => {
    const currentDraft = getDraft();
    const original = originalRef.current;
    const originalGlossary = original.glossary ?? {};
    const glossaryChanged = Object.keys(glossaryItems).length !== Object.keys(originalGlossary).length
      || Object.entries(glossaryItems).some(([term, translation]) => originalGlossary[term] !== translation);
    const presetsChanged = Object.entries(currentDraft.providerConfigs ?? {}).some(([provider, preset]) => {
      if (provider === currentDraft.service) return false;
      const saved = original.providerConfigs?.[provider];
      return preset.apiKey !== (saved?.apiKey ?? "")
        || preset.modelId !== (saved?.modelId ?? "")
        || preset.endpointUrl !== (saved?.endpointUrl ?? "");
    });
    const hasChanges =
      glossaryChanged || presetsChanged ||
      currentDraft.service !== original.service ||
      currentDraft.apiKey !== original.apiKey ||
      currentDraft.modelId !== original.modelId ||
      currentDraft.endpointUrl !== original.endpointUrl ||
      currentDraft.customPrompt !== original.customPrompt ||
      currentDraft.promptMode !== (original.promptMode ?? "v2_universal") ||
      currentDraft.processingDevice !== original.processingDevice ||
      currentDraft.appLanguage !== original.appLanguage ||
      currentDraft.memoryMode !== (original.memoryMode ?? "warm") ||
      currentDraft.autoCleanup !== (original.autoCleanup ?? true) ||
      currentDraft.defaultFont !== (original.defaultFont ?? "auto") ||
      currentDraft.textCase !== (original.textCase ?? "uppercase") ||
      currentDraft.confidenceThreshold !== (original.confidenceThreshold ?? 0.45);

    if (hasChanges && saveStatus !== "success") {
      onClose(false, currentDraft);
    } else {
      onClose(true);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && !e.defaultPrevented && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        handleAttemptClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const hasGpu = deviceSpecs && deviceSpecs.vram_gb > 0;

  const deviceOptions = [
    {
      value: "auto",
      label: t.settings.deviceAuto,
      sublabel: t.settings.deviceAutoSub,
    },
    {
      value: "gpu",
      label: t.settings.deviceGpu,
      sublabel: hasGpu ? t.settings.deviceGpuSubDetected : t.settings.deviceGpuSubNotFound,
    },
    {
      value: "cpu",
      label: t.settings.deviceCpu,
      sublabel: t.settings.deviceCpuSub,
    },
  ];

  const serviceOptionsList = [
    { value: "openrouter", label: "OpenRouter" },
    { value: "openai", label: "OpenAI" },
    { value: "anthropic", label: "Anthropic" },
    { value: "gemini", label: "Google Gemini" },
    { value: "custom", label: "Custom Endpoint" },
  ];
  const savedProvider = serviceOptionsList.find(({ value }) => value === initialSettings.service)?.label
    ?? initialSettings.service;
  const hasUnsavedConnection = service !== initialSettings.service
    || apiKey.trim() !== initialSettings.apiKey
    || modelId.trim() !== initialSettings.modelId
    || endpointUrl.trim() !== initialSettings.endpointUrl;

  const languageAppOptions = [
    { value: "system", label: isEn ? "Follow device language" : "Ikuti bahasa perangkat" },
    { value: "id", label: t.settings.appLangOptions.id },
    { value: "en", label: t.settings.appLangOptions.en },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
      <div className="fixed inset-0 z-50 flex justify-end">
        {/* Backdrop with smooth fade */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          onClick={handleAttemptClose}
          className="absolute inset-0 bg-[#1C1B22]/45 backdrop-blur-[2px]"
        />

        {/* Sheet Content with smooth slide */}
        <motion.div
          initial={{ translateX: "100%", opacity: 0.8 }}
          animate={{ translateX: "0%", opacity: 1 }}
          exit={{ translateX: "100%", opacity: 0 }}
          transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-[650px] bg-[var(--surface)] text-[var(--fg)] h-full shadow-2xl border-l border-[var(--border)] flex flex-col justify-between z-10 overflow-hidden"
          role="dialog"
          aria-modal="true"
          data-settings-dialog
        >
          {/* Top Header */}
          <div className="flex flex-col flex-1 min-h-0">
            <div className="flex items-center justify-between p-6 pb-4 border-b border-[var(--border)] bg-[var(--surface)]">
              <h2 className="text-[17px] font-bold tracking-tight">{t.settings.title}</h2>
              <button
                type="button"
                onClick={handleAttemptClose}
                className="p-1.5 rounded-[8px] text-[var(--fg-subtle)] hover:text-[var(--fg)] hover:bg-[var(--surface-muted)] transition-colors"
                aria-label={t.settings.btnCancel}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4 Tabs in 1 Row - Flexible & Clean */}
            <div className="px-5 py-2.5 bg-[var(--surface-muted)] border-b border-[var(--border)]">
              <div className="flex items-center space-x-1.5 p-1 bg-[var(--surface)] rounded-[12px] border border-[var(--border)] w-full">
                <button
                  type="button"
                  onClick={() => setActiveTab("services")}
                  className={`flex-1 py-2 px-2 text-[12px] font-bold rounded-[8px] transition-all flex items-center justify-center space-x-1.5 min-w-0 ${
                    activeTab === "services"
                      ? "bg-[var(--accent-600)] text-white shadow-sm"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  <Key className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{t.settings.tabServices}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("appearance")}
                  className={`flex-1 py-2 px-2 text-[12px] font-bold rounded-[8px] transition-all flex items-center justify-center space-x-1.5 min-w-0 ${
                    activeTab === "appearance"
                      ? "bg-[var(--accent-600)] text-white shadow-sm"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{t.settings.tabAppearance}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("device")}
                  className={`flex-1 py-2 px-2 text-[12px] font-bold rounded-[8px] transition-all flex items-center justify-center space-x-1.5 min-w-0 ${
                    activeTab === "device"
                      ? "bg-[var(--accent-600)] text-white shadow-sm"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{t.settings.tabDevice}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("glossary")}
                  className={`flex-1 py-2 px-2 text-[12px] font-bold rounded-[8px] transition-all flex items-center justify-center space-x-1.5 min-w-0 ${
                    activeTab === "glossary"
                      ? "bg-[var(--accent-600)] text-white shadow-sm"
                      : "text-[var(--fg-muted)] hover:text-[var(--accent-600)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{t.settings.tabGlossary}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("about")}
                  className={`flex-1 py-2 px-2 text-[12px] font-bold rounded-[8px] transition-all flex items-center justify-center space-x-1.5 min-w-0 ${
                    activeTab === "about"
                      ? "bg-[var(--accent-600)] text-white shadow-sm"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  <Info className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{t.settings.tabAbout}</span>
                </button>
              </div>
            </div>

            {/* Scrollable Tab Content */}
            <div className="p-6 space-y-5 overflow-y-auto flex-1 bg-[var(--surface)]">
              {/* TAB 1: API KEY & CUSTOM PROMPT */}
              {activeTab === "services" && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  <div>
                    <label className="text-[13px] font-bold block mb-1.5">
                      {t.settings.labelServiceSelect}
                    </label>
                    <CustomSelect
                      options={serviceOptionsList}
                      value={service}
                      onChange={handleServiceChange}
                    />
                    {hasUnsavedConnection && (
                      <p className="mt-2 text-xs text-[var(--fg-muted)]">
                        {isEn
                          ? `Translation uses the saved ${savedProvider} settings. Save changes to use this configuration.`
                          : `Terjemahan memakai setelan ${savedProvider} yang tersimpan. Simpan perubahan untuk memakai konfigurasi ini.`}
                      </p>
                    )}
                  </div>
                  {service === "openrouter" && (
                    <button type="button" onClick={onOpenApiGuide} className="text-sm font-semibold text-[var(--accent-600)] hover:underline">
                      {isEn ? "How to get an OpenRouter key" : "Cara mendapatkan key OpenRouter"}
                    </button>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-[13px] font-bold block">
                      {service === "custom"
                        ? (isEn ? "Access key (optional)" : "API key (opsional)")
                        : t.settings.labelApiKey}
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type={showKey ? "text" : "password"}
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder={t.settings.placeholderApiKey}
                        className="w-full h-10 pl-3.5 pr-20 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-[13px] placeholder-[var(--fg-subtle)] focus:outline-none focus:border-[var(--accent-600)] focus:ring-2 focus:ring-[var(--accent-500)]/20 transition-all font-mono [::-ms-reveal]:hidden [::-ms-clear]:hidden [::-webkit-contacts-auto-fill-button]:hidden"
                      />
                      <div className="absolute right-2 flex items-center space-x-1">
                        <button
                          type="button"
                          onClick={() => setShowKey(!showKey)}
                          className="p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)] transition-colors"
                          title={showKey ? t.settings.hideKeyTooltip : t.settings.showKeyTooltip}
                        >
                          {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={handlePasteKey}
                          className="p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)] transition-colors"
                          title={t.settings.pasteClipboardTooltip}
                        >
                          <Clipboard className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-[12px] text-[var(--fg-subtle)]">
                      {service === "custom"
                        ? (isEn
                          ? "Leave this blank if your local endpoint allows requests without a key."
                          : "Kosongkan kolom ini jika endpoint lokal bisa diakses tanpa key.")
                        : t.settings.explanationApiKey}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[13px] font-bold block">
                      {t.settings.labelModelId}
                    </label>
                    <input
                      type="text"
                      value={modelId}
                      onChange={(e) => setModelId(e.target.value)}
                      placeholder={t.settings.placeholderModelId}
                      className="w-full h-10 px-3.5 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-[13px] placeholder-[var(--fg-subtle)] focus:outline-none focus:border-[var(--accent-600)] focus:ring-2 focus:ring-[var(--accent-500)]/20 transition-all font-mono"
                    />
                    <p className="text-[12px] text-[var(--fg-subtle)]">
                      {t.settings.explanationModelId}
                    </p>
                  </div>



                  {/* Service URL - Dipindahkan ke atas AI Instruction Style */}
                  {service === "custom" && (
                    <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
                      <label className="text-[13px] font-bold block">
                        {t.settings.labelEndpointUrl}
                      </label>
                      <input
                        type="url"
                        value={endpointUrl}
                        onChange={(e) => setEndpointUrl(e.target.value)}
                        placeholder="https://your-custom-llm-api.com/v1/chat/completions"
                        className="w-full h-10 px-3.5 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-[13px] placeholder-[var(--fg-subtle)] focus:outline-none focus:border-[var(--accent-600)] transition-all font-mono"
                      />
                    </div>
                  )}

                  {/* Mode Instruksi Terjemahan AI */}
                  <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
                    <label className="text-[13px] font-bold flex items-center space-x-1.5">
                      <Sparkles className="w-4 h-4 text-[var(--accent-600)]" />
                      <span>{t.settings.labelPromptMode}</span>
                    </label>
                    <CustomSelect
                      value={promptMode}
                      onChange={(v) => setPromptMode(v as any)}
                      options={[
                        {
                          value: "v2_universal",
                          label: t.settings.promptModeOptions.v2_universal,
                          sublabel: t.settings.promptModeOptions.v2_universal_desc,
                        },
                        {
                          value: "v1_legacy",
                          label: t.settings.promptModeOptions.v1_legacy,
                          sublabel: t.settings.promptModeOptions.v1_legacy_desc,
                        },
                        {
                          value: "custom",
                          label: t.settings.promptModeOptions.custom,
                          sublabel: t.settings.promptModeOptions.custom_desc,
                        },
                      ]}
                    />
                  </div>

                  {promptMode === "custom" && (
                    <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
                      <label className="text-[13px] font-bold flex items-center space-x-1.5">
                        <MessageSquareCode className="w-4 h-4 text-[var(--accent-600)]" />
                        <span>{t.settings.labelCustomPrompt}</span>
                      </label>
                      <textarea
                        rows={4}
                        value={customPrompt}
                        onChange={(e) => setCustomPrompt(e.target.value)}
                        placeholder={t.settings.placeholderCustomPrompt}
                        className="w-full p-3 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-[13px] placeholder-[var(--fg-subtle)] focus:outline-none focus:border-[var(--accent-600)] transition-all font-mono resize-none"
                      />
                      <p className="text-[12px] text-[var(--fg-subtle)] leading-snug">
                        {t.settings.explanationCustomPrompt}
                      </p>
                    </div>
                  )}

                  {/* High-Visibility Status Alert Banner & Test Key Button */}
                  <div className="pt-3 space-y-3 border-t border-[var(--border)]">
                    <p className="text-xs text-[var(--fg-subtle)]">
                      {isEn
                        ? "Sends a short translation request to the selected model and may use provider quota."
                        : "Mengirim permintaan terjemahan singkat ke model yang dipilih dan bisa memakai kuota provider."}
                    </p>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={handleTestKey}
                        disabled={testStatus === "testing"}
                        className="h-9 px-4 rounded-[8px] bg-[var(--surface-muted)] hover:bg-[var(--accent-50)] hover:text-[var(--accent-600)] text-[var(--fg)] text-[13px] font-bold transition-all border border-[var(--border)] flex items-center space-x-2 shadow-xs"
                      >
                        {testStatus === "testing" ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-600)]" />
                            <span>{t.settings.testingLabel}</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3.5 h-3.5 text-[var(--accent-600)]" />
                            <span>{t.settings.btnTestKey}</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* High-visibility prominent status cards */}
                    {testStatus === "success" && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-4 rounded-[12px] bg-[#047857] text-white border border-[#065F46] flex items-start space-x-3 shadow-md"
                      >
                        <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5 text-[#A7F3D0]" />
                        <div>
                          <p className="text-[14px] font-extrabold text-white">{t.settings.testSuccessTitle}</p>
                          <p className="text-[13px] font-semibold text-white/95 leading-snug mt-0.5">{testMessage || t.settings.testSuccess}</p>
                        </div>
                      </motion.div>
                    )}

                    {testStatus === "failed" && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-4 rounded-[12px] bg-[#B91C1C] text-white border border-[#7F1D1D] flex items-start space-x-3 shadow-md"
                      >
                        <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-[#FECDD3]" />
                        <div>
                          <p className="text-[14px] font-extrabold text-white">{t.settings.testFailedTitle}</p>
                          <p className="text-[13px] font-semibold text-white/95 leading-snug mt-0.5">{testMessage || t.settings.testFailed}</p>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* TAB 2: APPEARANCE & APP LANGUAGE */}
              {activeTab === "appearance" && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div>
                    <label className="text-[13px] font-bold block mb-2">
                      {t.settings.labelAppLang}
                    </label>
                    <CustomSelect
                      options={languageAppOptions}
                      value={appLanguage}
                      onChange={handleAppLanguageChange}
                    />
                  </div>

                  <div>
                    <label className="text-[13px] font-bold block mb-2">
                      {t.settings.labelTheme}
                    </label>

                    <div className="grid grid-cols-3 gap-2 bg-[var(--surface-muted)] p-1 rounded-[12px] border border-[var(--border)]">
                      <button
                        type="button"
                        onClick={() => setTheme("light")}
                        className={`relative py-2.5 rounded-[8px] text-[13px] font-semibold transition-all flex items-center justify-center space-x-1.5 ${
                          theme === "light"
                            ? "bg-[var(--surface)] text-[var(--accent-600)] dark:text-[var(--accent-500)] shadow-sm"
                            : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        }`}
                      >
                        <Sun className="w-4 h-4 text-[#C08A3E]" />
                        <span>{t.settings.themeLight}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTheme("dark")}
                        className={`relative py-2.5 rounded-[8px] text-[13px] font-semibold transition-all flex items-center justify-center space-x-1.5 ${
                          theme === "dark"
                            ? "bg-[var(--surface)] text-[var(--accent-600)] dark:text-[var(--accent-500)] shadow-sm"
                            : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        }`}
                      >
                        <Moon className="w-4 h-4 text-[var(--accent-500)]" />
                        <span>{t.settings.themeDark}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTheme("system")}
                        className={`relative py-2.5 rounded-[8px] text-[13px] font-semibold transition-all flex items-center justify-center space-x-1.5 ${
                          theme === "system"
                            ? "bg-[var(--surface)] text-[var(--accent-600)] dark:text-[var(--accent-500)] shadow-sm"
                            : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        }`}
                      >
                        <Monitor className="w-4 h-4 text-[var(--fg-subtle)]" />
                        <span>{t.settings.themeSystem}</span>
                      </button>
                    </div>
                  </div>

                  {/* Default Studio Font */}
                  <div>
                    <label className="text-[13px] font-bold block mb-2">
                      {isEn ? "Default Studio Font" : "Font Studio Default"}
                    </label>
                    <CustomSelect
                      options={[
                        {
                          value: "auto",
                          label: isEn ? "Automatic (recommended)" : "Otomatis (disarankan)",
                          sublabel: isEn ? "We choose the font that best matches the image." : "Sistem memilih font paling sesuai dengan komik.",
                        },
                        {
                          label: isEn ? "Comic & Dialog Fonts" : "Font Komik & Dialog",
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
                          label: isEn ? "Shout & Display Fonts" : "Font Shout & Display",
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
                          label: isEn ? "Clean & Narrative Fonts" : "Rapi & Mudah Dibaca",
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
                      ]}
                      value={defaultFont}
                      onChange={setDefaultFont}
                    />
                    <p className="text-[11.5px] text-[var(--fg-subtle)] mt-1.5 leading-relaxed">
                      {isEn
                        ? "Select the default typeface used for rendering translated comic speech bubbles."
                        : "Pilihlah gaya font default yang dipakai untuk menuliskan hasil terjemahan balon komik."}
                    </p>
                  </div>

                  {/* Text Case Preference */}
                  <div>
                    <label className="text-[13px] font-bold block mb-2">
                      {isEn ? "Default Text Format (Capitalization)" : "Format Huruf Teks (Kapitalisasi)"}
                    </label>
                    <CustomSelect
                      options={[
                        { value: "uppercase", label: isEn ? "UPPERCASE ALL" : "HURUF KAPITAL SEMUA" },
                        { value: "sentence", label: isEn ? "Sentence Case" : "Kalimat Normal" },
                      ]}
                      value={textCase}
                      onChange={setTextCase}
                    />
                  </div>

                  {/* Custom Font Upload Section */}
                  <div className="pt-4 border-t border-[var(--border)] space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="text-[13px] font-bold block text-[var(--fg)]">
                          {isEn ? "Import Custom Fonts (.TTF / .OTF)" : "Import Font Custom (.TTF / .OTF)"}
                        </label>
                        <p className="text-[11.5px] text-[var(--fg-subtle)] mt-0.5">
                          {isEn ? "Add your own typography files to use in comic translations." : "Tambahkan file font Anda sendiri untuk dipakai pada terjemahan komik."}
                        </p>
                      </div>

                      <label className="h-9 px-3.5 rounded-[8px] bg-[var(--accent-600)] hover:bg-[var(--accent-500)] active:scale-[0.99] text-white text-[12.5px] font-bold cursor-pointer transition-all flex items-center space-x-1.5 shadow-sm select-none shrink-0">
                        <Upload className="w-3.5 h-3.5 text-white flex-shrink-0" />
                        <span className="text-white font-bold">{isUploadingFont ? (isEn ? "Uploading..." : "Mengunggah...") : (isEn ? "Upload Font" : "Upload Font")}</span>
                        <input type="file" accept=".ttf,.otf,.woff,.woff2" onChange={handleFontFileUpload} className="hidden" disabled={isUploadingFont} />
                      </label>
                    </div>

                    {/* Custom Fonts List */}
                    <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                      {customFonts.filter((f) => f.is_custom).length === 0 ? (
                        <div className="p-3 text-center text-[11.5px] text-[var(--fg-subtle)] border border-dashed border-[var(--border)] rounded-[8px]">
                          {isEn ? "No custom fonts imported yet." : "Belum ada font custom yang diimpor."}
                        </div>
                      ) : (
                        customFonts
                          .filter((f) => f.is_custom)
                          .map((font) => (
                            <div key={font.file} className="flex items-center justify-between p-2.5 bg-[var(--surface-muted)] border border-[var(--border)] rounded-[8px] text-[12px]">
                              <div className="flex items-center space-x-2 min-w-0">
                                <Type className="w-4 h-4 text-[var(--accent-600)]" />
                                <span className="font-bold text-[var(--fg)] truncate">{font.name}</span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-600)]/10 text-[var(--accent-600)] font-mono font-semibold">.TTF/.OTF</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomFont(font.file)}
                                className="p-1 text-[var(--fg-subtle)] hover:text-rose-500 rounded transition-colors cursor-pointer"
                                title={isEn ? "Delete font" : "Hapus font"}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                      )}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 3: FULL HARDWARE SPECS */}
              {activeTab === "device" && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  <div className="p-4 rounded-[12px] bg-[var(--surface-muted)] border border-[var(--border)] space-y-3">
                    <div className="flex items-center space-x-2 text-[13px] font-bold text-[var(--fg)] border-b border-[var(--border)] pb-2">
                      <Server className="w-4 h-4 text-[var(--accent-600)]" />
                      <span>{t.settings.hardwareCardTitle}</span>
                    </div>

                    <div className="space-y-2 text-[13px]">
                      <div className="flex justify-between py-1 border-b border-[var(--border)]/60">
                        <span className="text-[var(--fg-subtle)]">{t.settings.specGpu}</span>
                        <span className="font-bold text-[var(--fg)] text-right">
                          {deviceSpecs?.gpu_name || "NVIDIA GeForce RTX 4060 Laptop GPU"}
                        </span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-[var(--border)]/60">
                        <span className="text-[var(--fg-subtle)]">{t.settings.specVram}</span>
                        <span className="font-bold text-[var(--success)] tabular-nums">
                          {deviceSpecs?.vram_gb || 8.0} GB VRAM
                        </span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-[var(--border)]/60">
                        <span className="text-[var(--fg-subtle)]">{t.settings.specRam}</span>
                        <span className="font-bold text-[var(--accent-600)] dark:text-[var(--accent-500)] tabular-nums">
                          {deviceSpecs?.ram_gb || 19.7} GB RAM
                        </span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-[var(--border)]/60">
                        <span className="text-[var(--fg-subtle)]">{t.settings.specCpu}</span>
                        <span className="font-bold text-[var(--fg)] tabular-nums">
                          {deviceSpecs?.cpu_model || "AMD Ryzen 7 7435HS"} ({deviceSpecs?.cpu_count || 16} Cores)
                        </span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-[var(--border)]/60">
                        <span className="text-[var(--fg-subtle)]">{t.settings.specOs}</span>
                        <span className="font-semibold text-[var(--fg)]">
                          {deviceSpecs?.os_name || "Windows 11"}
                        </span>
                      </div>

                      <div className="flex justify-between py-1">
                        <span className="text-[var(--fg-subtle)]">{t.settings.specCuda}</span>
                        <span className="font-mono text-[12px] text-[var(--fg-muted)]">
                          CUDA {deviceSpecs?.cuda_version || "12.1"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-[13px] font-bold block mb-1.5">
                      {t.settings.labelDeviceSelect}
                    </label>
                    <CustomSelect
                      options={deviceOptions}
                      value={processingDevice}
                      onChange={setProcessingDevice}
                    />
                  </div>

                  {processingDevice === "cpu" && (
                    <div className="p-3 rounded-[8px] bg-[var(--warning-bg)] border border-[var(--warning)]/30 text-[var(--warning)] text-[12px] font-medium leading-relaxed">
                      {t.settings.cpuWarningNote}
                    </div>
                  )}

                  {/* AI Model Memory Mode Setting (Ultra-Clean Studio Styling) */}
                  <div className="pt-3 border-t border-[var(--border)] space-y-3">
                    <label className="text-[13px] font-bold block text-[var(--fg)]">
                      {t.settings.labelMemoryMode}
                    </label>

                    <div className="grid grid-cols-1 gap-2.5">
                      {/* Option 1: Warm Start */}
                      <div
                        onClick={() => setMemoryMode("warm")}
                        className={`p-3.5 rounded-[14px] border cursor-pointer transition-all flex items-start space-x-3.5 ${
                          memoryMode === "warm"
                            ? "bg-[var(--accent-50)]/60 dark:bg-[var(--accent-100)]/10 border-[var(--accent-600)] shadow-xs ring-1 ring-[var(--accent-600)]/30"
                            : "bg-[var(--surface-muted)] border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--surface)]"
                        }`}
                      >
                        <div className={`p-2 rounded-[10px] flex-shrink-0 transition-colors ${
                          memoryMode === "warm"
                            ? "bg-[var(--accent-600)] text-white shadow-xs"
                            : "bg-[var(--surface)] text-[var(--fg-subtle)] border border-[var(--border)]"
                        }`}>
                          <Zap className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="text-[13px] font-bold text-[var(--fg)]">
                              {t.settings.memoryModeWarm}
                            </span>
                            {memoryMode === "warm" && (
                              <span className="px-2 py-0.5 rounded-full bg-[var(--accent-600)] text-white text-[10px] font-bold uppercase tracking-wider">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[var(--fg-subtle)] mt-1 leading-relaxed">
                            {t.settings.memoryModeWarmDesc}
                          </p>
                        </div>
                      </div>

                      {/* Option 2: Eco Mode */}
                      <div
                        onClick={() => setMemoryMode("low_ram")}
                        className={`p-3.5 rounded-[14px] border cursor-pointer transition-all flex items-start space-x-3.5 ${
                          memoryMode === "low_ram"
                            ? "bg-[var(--accent-50)]/60 dark:bg-[var(--accent-100)]/10 border-[var(--accent-600)] shadow-xs ring-1 ring-[var(--accent-600)]/30"
                            : "bg-[var(--surface-muted)] border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--surface)]"
                        }`}
                      >
                        <div className={`p-2 rounded-[10px] flex-shrink-0 transition-colors ${
                          memoryMode === "low_ram"
                            ? "bg-emerald-600 text-white shadow-xs"
                            : "bg-[var(--surface)] text-[var(--fg-subtle)] border border-[var(--border)]"
                        }`}>
                          <Leaf className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="text-[13px] font-bold text-[var(--fg)]">
                              {t.settings.memoryModeLowRam}
                            </span>
                            {memoryMode === "low_ram" && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[var(--fg-subtle)] mt-1 leading-relaxed">
                            {t.settings.memoryModeLowRamDesc}
                          </p>
                        </div>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
                      <input type="checkbox" checked={autoCleanup} onChange={(event) => setAutoCleanup(event.target.checked)} />
                      {isEn ? "Clear temporary files after translation" : "Bersihkan file sementara setelah terjemahan"}
                    </label>

                    {/* Action Buttons: Clear GPU Memory & Clear Disk Cache */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleUnloadMemoryNow}
                        disabled={isUnloading}
                        className="py-2.5 px-3 rounded-[10px] bg-[var(--surface-muted)] hover:bg-[var(--surface)] border border-[var(--border)] text-[var(--fg)] text-[11.5px] font-semibold flex items-center justify-center space-x-1.5 transition-all shadow-2xs hover:border-[var(--accent-600)]/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[var(--accent-600)]" />
                        <span>{isUnloading ? "Clearing RAM..." : (isEn ? "Unload RAM Models" : "Kosongkan RAM VRAM")}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCleanupTempCache}
                        disabled={isCleaningCache || isProcessing}
                        className="py-2.5 px-3 rounded-[10px] bg-[var(--surface-muted)] hover:bg-[var(--surface)] border border-[var(--border)] text-[var(--fg)] text-[11.5px] font-semibold flex items-center justify-center space-x-1.5 transition-all shadow-2xs hover:border-amber-500/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-amber-500" />
                        <span>{isCleaningCache ? "Cleaning Cache..." : (isEn ? "Clean Disk Cache" : "Bersihkan Cache Disk")}</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 4: GLOSARIUM */}
              {activeTab === "glossary" && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  <div className="p-4 rounded-[14px] bg-[var(--surface-muted)] border border-[var(--border)] space-y-1">
                    <h3 className="text-[14px] font-bold text-[var(--fg)]">{t.settings.glossaryTitle}</h3>
                    <p className="text-[12px] text-[var(--fg-subtle)] leading-relaxed">{t.settings.glossaryDesc}</p>
                  </div>

                  {/* Form Tambah Term Baru */}
                  <div className="p-3 bg-[var(--surface)] border border-[var(--border)] rounded-[12px] space-y-2">
                    <div className="flex items-center space-x-2">
                      <input
                        type="text"
                        placeholder={t.settings.placeholderOrigTerm}
                        value={newOrigTerm}
                        onChange={(e) => setNewOrigTerm(e.target.value)}
                        className="flex-1 p-2 text-[12px] rounded-[6px] bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg)] focus:outline-none focus:border-[var(--accent-600)]"
                      />
                      <span className="text-[12px] text-[var(--accent-600)] font-bold">➔</span>
                      <input
                        type="text"
                        placeholder={t.settings.placeholderTransTerm}
                        value={newTransTerm}
                        onChange={(e) => setNewTransTerm(e.target.value)}
                        className="flex-1 p-2 text-[12px] rounded-[6px] bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg)] focus:outline-none focus:border-[var(--accent-600)]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddGlossaryItem}
                      className="w-full py-2 bg-[var(--accent-600)] hover:bg-[var(--accent-700)] text-white hover:text-white font-bold text-[12px] rounded-[6px] transition-all cursor-pointer shadow-xs active:scale-[0.99]"
                    >
                      {t.settings.btnAddGlossaryTerm}
                    </button>
                  </div>

                  {/* Lista Istilah */}
                  <div className="space-y-1.5 max-h-[320px] overflow-y-auto pr-1">
                    {Object.entries(glossaryItems).length === 0 ? (
                      <div className="p-6 text-center text-[12px] text-[var(--fg-subtle)] border border-dashed border-[var(--border)] rounded-[12px]">
                        {t.settings.emptyGlossary}
                      </div>
                    ) : (
                      Object.entries(glossaryItems).map(([orig, trans]) => (
                        <div
                          key={orig}
                          className="flex items-center justify-between p-3 bg-[var(--surface)] border border-[var(--border)] rounded-[8px] text-[12px] hover:border-[var(--accent-600)]/40 transition-all shadow-2xs"
                        >
                          <div className="flex items-center space-x-2 min-w-0">
                            <span className="font-bold text-[var(--fg)] truncate">{orig}</span>
                            <span className="text-[var(--accent-600)] font-bold">➔</span>
                            <span className="font-medium text-[var(--fg-muted)] truncate">{trans}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveGlossaryItem(orig)}
                            className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded transition-all cursor-pointer"
                            title={isEn ? "Delete term" : "Hapus istilah"}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              )}

              {/* TAB 5: ABOUT */}
              {activeTab === "about" && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-5"
                >
                  <div className="p-5 rounded-[14px] bg-[var(--surface-muted)] border border-[var(--border)] space-y-3">
                    <div className="flex items-center space-x-3">
                      <Image src="/mirutl-logo.png" alt="" width={40} height={40} unoptimized className="shrink-0" />
                      <div>
                        <h3 className="text-[15px] font-bold text-[var(--fg)]">
                          {t.settings.aboutTitle}
                        </h3>
                        <p className="text-[12px] text-[var(--accent-600)] font-semibold">
                          {t.settings.aboutVersion}
                        </p>
                      </div>
                    </div>

                    <p className="text-[13px] text-[var(--fg-muted)] leading-relaxed pt-1">
                      {t.settings.aboutDesc}
                    </p>
                    {onOpenWorkspaceTour && (
                      <button type="button" className="text-sm font-semibold text-[var(--accent-600)] hover:underline"
                        onClick={() => { handleAttemptClose(); onOpenWorkspaceTour(); }}>
                        {isEn ? "Replay Studio tour" : "Ulangi tur Studio"}
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    <a
                      href={t.settings.githubUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full p-3.5 rounded-[10px] bg-[var(--surface-muted)] hover:bg-[var(--accent-50)] border border-[var(--border)] flex items-center justify-between text-[13px] font-semibold text-[var(--fg)] transition-all"
                    >
                      <div className="flex items-center space-x-2.5">
                        <Code2 className="w-4 h-4 text-[var(--accent-600)]" />
                        <span>{t.settings.githubLinkText}</span>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[var(--fg-subtle)]" />
                    </a>

                    {donationLinks.map(({ label, href, region }) => (
                      <a
                        key={href}
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full p-3.5 rounded-[10px] bg-[var(--surface-muted)] hover:bg-[var(--accent-50)] border border-[var(--border)] flex items-center justify-between text-[13px] font-semibold text-[var(--fg)] transition-all"
                      >
                        <div className="flex items-center space-x-2.5">
                          <Heart className="w-4 h-4 text-[var(--accent-600)]" aria-hidden="true" />
                          <span>{isEn ? `Donate on ${label}` : `Donasi lewat ${label}`}</span>
                        </div>
                        <span className="ms-2 flex items-center gap-2 text-right text-xs font-medium text-[var(--fg-muted)]">
                          {t.header[region]}
                          <ExternalLink className="size-4 shrink-0 text-[var(--fg-subtle)]" aria-hidden="true" />
                        </span>
                      </a>
                    ))}
                  </div>
                </motion.div>
              )}
            </div>
          </div>

          {/* Bottom Footer Action Buttons with Generous Padding */}
          <div className="px-6 py-4 border-t border-[var(--border)] flex items-center justify-end space-x-3 bg-[var(--surface)] flex-shrink-0">
            <button
              type="button"
              onClick={handleAttemptClose}
              className="h-10 px-4 rounded-[8px] text-[13px] font-bold text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] transition-colors"
            >
              {t.settings.btnCancel}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saveStatus === "saving"}
              className="h-10 px-5 rounded-[8px] bg-[var(--accent-600)] hover:bg-[var(--accent-500)] active:scale-[0.99] text-white text-[13px] font-bold transition-all shadow-sm flex items-center space-x-2"
            >
              {saveStatus === "saving" ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t.settings.btnSavingSettings}</span>
                </>
              ) : saveStatus === "success" ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  <span>{t.settings.savedLabel}</span>
                </>
              ) : (
                <span>{t.settings.btnSaveSettings}</span>
              )}
            </button>
          </div>
        </motion.div>
      </div>
      )}
    </AnimatePresence>
  );
};
