"use client";

import React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { useI18n } from "@/lib/i18n";
import { Settings, Info, Heart, HandHeart, Coffee, Star } from "lucide-react";
import { duration, ease, useMotionSafe } from "@/lib/motion";
import { donationLinks } from "@/lib/support-links";

interface HeaderProps {
  onOpenSettings: (tab?: "services" | "appearance" | "device" | "about") => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSettings }) => {
  const { t } = useI18n();
  const { reduce } = useMotionSafe();
  const supportLinks = [
    { ...donationLinks[0], icon: HandHeart },
    { ...donationLinks[1], icon: Coffee },
    { label: "GitHub", href: t.settings.githubUrl, ariaLabel: t.header.supportStar, icon: Star },
  ];

  return (
    <header className="sticky top-0 z-30 shrink-0 bg-[var(--surface)] transition-colors">
      <div className="flex h-[56px] items-center justify-between gap-2 border-b border-[var(--border)] px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3 cursor-pointer" onClick={() => onOpenSettings("about")}>
          <Image src="/mirutl-logo.png" alt="" width={32} height={32} unoptimized className="shrink-0" />
          <div className="flex min-w-0 flex-col">
            <span className="text-[15px] font-bold text-[var(--fg)] tracking-tight leading-none">
              {t.header.wordmark}
            </span>
            <span className="hidden sm:block text-[11px] text-[var(--fg-subtle)] font-medium mt-0.5">
              {t.header.subtitle}
            </span>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onOpenSettings("about")}
            className="w-9 h-9 rounded-[8px] bg-[var(--surface-muted)] hover:bg-[var(--accent-50)] text-[var(--fg-muted)] hover:text-[var(--fg)] transition-all flex items-center justify-center border border-[var(--border)]"
            aria-label={t.header.tooltipAbout}
            title={t.header.tooltipAbout}
          >
            <Info className="w-4 h-4 text-[var(--accent-600)]" />
          </button>

          <button
            type="button"
            onClick={() => onOpenSettings("services")}
            data-tour-anchor="settings"
            className="w-9 h-9 rounded-[8px] bg-[var(--surface-muted)] hover:bg-[var(--accent-50)] text-[var(--fg-muted)] hover:text-[var(--fg)] transition-all flex items-center justify-center border border-[var(--border)]"
            aria-label={t.header.tooltipSettings}
            title={t.header.tooltipSettings}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
      <aside aria-label={t.header.support} className="studio-support-banner flex h-[var(--support-banner-height)] items-center justify-center overflow-hidden px-2">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: duration.slow, ease: ease.out }}
          className="flex items-center justify-center gap-2 whitespace-nowrap sm:gap-5"
        >
          <span className="flex items-center gap-2 text-xs font-bold text-[var(--fg)] sm:text-[15px]">
            <motion.span
              aria-hidden="true"
              animate={reduce ? undefined : { scale: [1, 1.14, 1] }}
              transition={{ delay: duration.base, duration: duration.slow, ease: ease.inOut }}
              className="hidden size-8 place-items-center rounded-[10px] bg-[var(--accent-600)] text-[var(--accent-fg)] shadow-sm sm:grid"
            >
              <Heart className="size-4 fill-current" />
            </motion.span>
            {t.header.support}
          </span>
          <div className="flex items-center gap-1 sm:gap-2">
            {supportLinks.map(({ label, href, ariaLabel, icon: Icon }, index) => (
              <motion.a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={ariaLabel}
                initial={reduce ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: reduce ? 0 : 0.06 + index * 0.045, duration: duration.moderate, ease: ease.out }}
                whileHover={reduce ? undefined : { y: -2 }}
                whileTap={reduce ? undefined : { scale: 0.96 }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--accent-300)] bg-[var(--surface)] px-2 text-[11px] font-semibold text-[var(--accent-600)] shadow-sm hover:border-[var(--accent-600)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-600)] sm:h-9 sm:px-3.5 sm:text-[13px]"
              >
                <Icon className="hidden size-3.5 sm:block" aria-hidden="true" />
                {label}
              </motion.a>
            ))}
          </div>
        </motion.div>
      </aside>
    </header>
  );
};

