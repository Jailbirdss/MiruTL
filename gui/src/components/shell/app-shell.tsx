"use client";

import React, { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Header } from "./header";
import { SettingsSheet, type DeviceSpecs, type SettingsDraft } from "./settings-sheet";
import { AnimatePresence, motion } from "framer-motion";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import { ApiKeyGuide } from "./api-key-guide";
import { loadApiSettings } from "@/lib/api-settings";
import { WorkspaceTour } from "./workspace-tour";

const GUIDE_SEEN = "mirutl_illustrated_api_guide_seen";
const TOUR_SEEN = "mirutl_workspace_tour_seen";

function UpdateCompleteNotice({ version }: { version: string }) {
  const { lang } = useI18n();
  return <>{lang === "en" ? `MiruTL Studio v${version} was installed.` : `MiruTL Studio v${version} berhasil dipasang.`}</>;
}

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
  const { t } = useI18n();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [initialSettingsTab, setInitialSettingsTab] = useState<"services" | "appearance" | "device" | "about">("services");
  const [reopenDraft, setReopenDraft] = useState<SettingsDraft | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const completionShown = useRef(false);

  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    void invoke<string | null>("mirutl_completed_update").then((version) => {
      if (active && version && !completionShown.current) {
        completionShown.current = true;
        toast.success(<UpdateCompleteNotice version={version} />);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const { providerConfigs } = loadApiSettings(localStorage);
      if (!localStorage.getItem(TOUR_SEEN) && !localStorage.getItem(GUIDE_SEEN)
        && !Object.values(providerConfigs).some(({ apiKey, endpointUrl }) => apiKey.trim() || endpointUrl.trim())) {
        setTourOpen(true);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  const closeTour = () => {
    localStorage.setItem(TOUR_SEEN, "1");
    setTourOpen(false);
  };

  const handleOpenSettings = (tab: "services" | "appearance" | "device" | "about" = "services") => {
    setInitialSettingsTab(tab);
    setIsSettingsOpen(true);
  };

  const handleCloseSettings = (saved: boolean, unsavedDraft?: SettingsDraft) => {
    setIsSettingsOpen(false);

    if (!saved && unsavedDraft) {
      setReopenDraft(unsavedDraft);
      toast(t.settings.toastUnsavedTitle, {
        description: t.settings.toastUnsavedBody,
        duration: 6000,
        action: {
          label: t.settings.toastUnsavedAction,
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
        onOpenWorkspaceTour={currentScreen === "home" ? () => setTourOpen(true) : undefined}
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
      {currentScreen === "home" && tourOpen && !guideOpen && !isSettingsOpen && (
        <WorkspaceTour onClose={closeTour} onApiGuide={() => {
          closeTour();
          setGuideOpen(true);
        }} />
      )}
    </div>
  );
};
