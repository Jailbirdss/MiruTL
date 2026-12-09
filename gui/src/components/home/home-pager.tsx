"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export function HomePager({ label, index, count, onChange }: {
  label: string;
  index: number;
  count: number;
  onChange: (index: number) => void;
}) {
  const { lang } = useI18n();
  if (count < 2) return null;
  const isEn = lang === "en";
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-1 text-xs text-[var(--fg-muted)]">
      <button type="button" className="studio-icon-button" disabled={index === 0}
        aria-label={isEn ? "Previous" : "Sebelumnya"} onClick={() => onChange(index - 1)}>
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
      <span aria-live="polite" className="tabular-nums">{index + 1} / {count}</span>
      <button type="button" className="studio-icon-button" disabled={index === count - 1}
        aria-label={isEn ? "Next" : "Berikutnya"} onClick={() => onChange(index + 1)}>
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
