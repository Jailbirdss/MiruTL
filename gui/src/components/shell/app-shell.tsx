"use client";

import React, { useEffect, useState } from "react";
import { Header } from "./header";
import { SettingsSheet, type DeviceSpecs, type SettingsDraft } from "./settings-sheet";
import { AnimatePresence, motion } from "framer-motion";
import { COPY } from "@/lib/copy";
import { toast } from "sonner";
import { ApiKeyGuide } from "./api-key-guide";
import { loadApiSettings } from "@/lib/api-settings";

const GUIDE_SEEN = "mirutl_illustrated_api_guide_seen";

export type ScreenState = "home" | "process" | "result";

interface AppShellProps {
  currentScreen: ScreenState;
  settingsDraft: SettingsDraft;
  onSaveSettings: (settings: SettingsDraft) => void;
  onCacheCleared: () => void;
  deviceSpecs: DeviceSpecs | null;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentScreen,
  settingsDraft,
  onSaveSettings,
  onCacheCleared,
  deviceSpecs,
  children,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [initialSettingsTab, setInitialSettingsTab] = useState<"services" | "appearance" | "device" | "about">("services");
  const [reopenDraft, setReopenDraft] = useState<SettingsDraft | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const { providerConfigs } = loadApiSettings(localStorage);
    if (!localStorage.getItem(GUIDE_SEEN) && !Object.values(providerConfigs).some(({ apiKey }) => apiKey.trim())) {
      setGuideOpen(true);
    }
  }, []);

  const handleOpenSettings = (tab: "services" | "appearance" | "device" | "about" = "services") => {
    setInitialSettingsTab(tab);
    setIsSettingsOpen(true);
  };

  const handleCloseSettings = (saved: boolean, unsavedDraft?: SettingsDraft) => {
    setIsSettingsOpen(false);

    if (!saved && unsavedDraft) {
      setReopenDraft(unsavedDraft);
      toast(COPY.settings.toastUnsavedTitle, {
        description: COPY.settings.toastUnsavedBody,
        duration: 6000,
        action: {
          label: COPY.settings.toastUnsavedAction,
          onClick: () => {
            setIsSettingsOpen(true);
          },
        },
      });
    } else {
      setReopenDraft(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)] text-[var(--fg)] transition-colors duration-200">
      {/* Persistent Header (56px) */}
      <Header onOpenSettings={handleOpenSettings} />

      <ApiKeyGuide
        open={guideOpen}
        onClose={() => {
          localStorage.setItem(GUIDE_SEEN, "1");
          setGuideOpen(false);
        }}
        onSettings={handleOpenSettings}
      />

      {/* Settings Sheet */}
      <SettingsSheet
        isOpen={isSettingsOpen}
        onClose={handleCloseSettings}
        initialSettings={settingsDraft}
        onSaveSettings={onSaveSettings}
        deviceSpecs={deviceSpecs}
        reopenDraft={reopenDraft}
        initialTab={initialSettingsTab}
        onOpenApiGuide={() => setGuideOpen(true)}
        onCacheCleared={onCacheCleared}
        isProcessing={currentScreen === "process"}
      />

      {/* State-Driven Screen Transitions */}
      <div className="flex-1 flex flex-col relative">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentScreen}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="flex-1 flex flex-col"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};
