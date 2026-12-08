"use client";

import React from "react";
import { motion } from "framer-motion";
import { useI18n } from "@/lib/i18n";

export type ResultTab = "compare" | "result" | "bubbles";

interface ViewTabsProps {
  activeTab: ResultTab;
  onTabChange: (tab: ResultTab) => void;
}

export const ViewTabs: React.FC<ViewTabsProps> = ({ activeTab, onTabChange }) => {
  const { t, lang } = useI18n();

  const tabs: { id: ResultTab; label: string }[] = [
    { id: "compare", label: t.result.tabCompare },
    { id: "result", label: t.result.tabResult },
    { id: "bubbles", label: t.result.tabBubbles },
  ];

  return (
    <div className="h-9 px-1 bg-[var(--surface-muted)] rounded-[8px] flex items-center space-x-1 border border-[var(--border)]">
      {tabs.map((tb) => {
        const isActive = activeTab === tb.id;
        const tabTooltip = tb.id === "compare"
          ? (lang === "en" ? "Slider view comparing original vs translated comic" : "Tampilan slider membandingkan komik asli vs hasil terjemahan")
          : tb.id === "result"
          ? (lang === "en" ? "View clean translated comic image" : "Tampilan gambar komik hasil terjemahan bersih")
          : (lang === "en" ? "Edit text, position, and fonts for all speech bubbles" : "Edit teks, posisi, dan font semua balon percakapan");

        return (
          <button
            key={tb.id}
            type="button"
            onClick={() => onTabChange(tb.id)}
            title={tabTooltip}
            className={`relative h-7 px-3.5 rounded-[6px] text-[13px] transition-colors focus-visible:outline-none cursor-pointer ${
              isActive
                ? "font-semibold text-[var(--accent-600)] dark:text-[var(--accent-500)]"
                : "font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            {isActive && (
              <motion.div
                layoutId="activeTabPill"
                className="absolute inset-0 bg-[var(--surface)] rounded-[6px] shadow-sm z-0"
                transition={{ type: "spring", stiffness: 500, damping: 35 }}
              />
            )}
            <span className="relative z-10">{tb.label}</span>
          </button>
        );
      })}
    </div>
  );
};
