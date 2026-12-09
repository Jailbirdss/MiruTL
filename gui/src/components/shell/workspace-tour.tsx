"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Languages, Play, Settings2, UploadCloud } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const STEPS = [
  {
    target: "import", icon: UploadCloud,
    en: ["Import your pages", "Drop a page or a ZIP/CBZ archive here. For a copied image, press Ctrl+V."],
    id: ["Masukkan halaman", "Tarik halaman atau arsip ZIP/CBZ ke sini. Untuk gambar yang sudah disalin, tekan Ctrl+V."],
  },
  {
    target: "languages", icon: Languages,
    en: ["Choose the languages", "Set the comic’s language and your output language. Use Auto Detect if you’re unsure of the source."],
    id: ["Pilih pasangan bahasa", "Atur bahasa komik dan bahasa hasilnya. Pilih Deteksi Otomatis kalau bahasa sumbernya belum diketahui."],
  },
  {
    target: "settings", icon: Settings2,
    en: ["Connect a translation provider", "Open Settings to choose a provider and test the connection. The API guide walks you through OpenRouter setup."],
    id: ["Hubungkan provider terjemahan", "Buka Pengaturan untuk memilih provider dan menguji koneksi. Panduan API menjelaskan cara menyiapkan OpenRouter."],
  },
  {
    target: "translate", icon: Play,
    en: ["Start translating", "Start once pages are queued. You can reopen saved work and retry unfinished pages from Translation History."],
    id: ["Mulai terjemahkan", "Mulai setelah halaman masuk antrean. Buka hasil tersimpan atau lanjutkan halaman yang belum selesai dari Riwayat Terjemahan."],
  },
];

interface TourPosition {
  left: number;
  top: number;
  width: number;
  height: number;
  panelLeft: number;
  panelTop: number;
}

export function WorkspaceTour({ onClose, onApiGuide }: { onClose: () => void; onApiGuide: () => void }) {
  const { lang } = useI18n();
  const isEn = lang === "en";
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [position, setPosition] = useState<TourPosition | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const step = STEPS[index];
  const [title, body] = isEn ? step.en : step.id;
  const Icon = step.icon;
  const final = index === STEPS.length - 1;

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  useLayoutEffect(() => {
    const target = document.querySelector<HTMLElement>(`[data-tour-anchor="${step.target}"]`);
    const panel = card.current;
    if (!panel) return;
    const anchor = target?.getBoundingClientRect();
    const headerBottom = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
    if (anchor && step.target !== "settings" && (anchor.top < headerBottom + 8 || anchor.bottom > window.innerHeight - 20)) {
      target?.scrollIntoView({ block: "center", behavior: "instant" });
    }

    const place = () => {
      const { innerWidth: vw, innerHeight: vh } = window;
      const margin = 12;
      const padding = 6;
      const rect = target?.getBoundingClientRect();
      const left = rect ? Math.max(0, rect.left - padding) : 0;
      const top = rect ? Math.max(0, rect.top - padding) : 0;
      const width = rect ? Math.max(0, Math.min(vw, rect.right + padding) - left) : 0;
      const height = rect ? Math.max(0, Math.min(vh, rect.bottom + padding) - top) : 0;
      const panelWidth = panel.offsetWidth;
      const panelHeight = panel.offsetHeight;
      const sideRight = left + width + margin;
      const sideLeft = left - margin - panelWidth;
      const bottom = top + height + margin;
      const above = top - panelHeight - margin;
      const maxTop = Math.max(margin, vh - panelHeight - margin);
      let panelLeft = (vw - panelWidth) / 2;
      let panelTop = (vh - panelHeight) / 2;
      if (width && height) {
        panelLeft = left + (width - panelWidth) / 2;
        if (bottom <= maxTop) panelTop = bottom;
        else if (above >= margin && above >= headerBottom) panelTop = above;
        else if (sideRight + panelWidth + margin <= vw || sideLeft >= margin) {
          panelLeft = sideRight + panelWidth + margin <= vw ? sideRight : sideLeft;
          panelTop = top + (height - panelHeight) / 2;
        } else panelTop = maxTop;
      }
      setPosition({
        left, top, width, height,
        panelLeft: Math.max(margin, Math.min(vw - panelWidth - margin, panelLeft)),
        panelTop: Math.max(margin, Math.min(maxTop, panelTop)),
      });
    };
    place();
    const observer = new ResizeObserver(place);
    if (target) observer.observe(target);
    observer.observe(panel);
    const settled = window.setTimeout(place, 250);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.clearTimeout(settled);
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [step.target]);

  useEffect(() => {
    next.current?.focus({ preventScroll: true });
  }, [index]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="workspace-tour-title"
      aria-describedby="workspace-tour-description"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-[var(--fg)] backdrop:bg-transparent"
    >
      {position && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-xl border-2 border-[var(--accent-300)]"
          style={{ boxShadow: "0 0 0 200vmax rgb(21 15 39 / 58%)" }}
          initial={false}
          animate={{ x: position.left, y: position.top, width: position.width, height: position.height }}
          transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
        />
      )}
      <motion.div
        ref={card}
        initial={false}
        animate={{ x: position?.panelLeft ?? 12, y: position?.panelTop ?? 12, opacity: position ? 1 : 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="absolute left-0 top-0 z-10 max-h-[calc(100dvh-24px)] w-[min(21rem,calc(100vw-24px))] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xl"
      >
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--fg-muted)]">
          <span className="studio-rail-icon"><Icon className="size-4" aria-hidden="true" /></span>
          <span>{isEn ? "Studio tour" : "Tur Studio"}</span>
          <span className="ml-auto tabular-nums">{index + 1} / {STEPS.length}</span>
        </div>
        <div aria-hidden="true" className="mb-3 h-1 overflow-hidden rounded-full bg-[var(--surface-muted)]">
          <motion.div
            className="h-full rounded-full bg-[var(--accent-600)]"
            initial={false}
            animate={{ width: `${(index + 1) * 100 / STEPS.length}%` }}
            transition={{ duration: reducedMotion ? 0 : 0.24, ease: "easeOut" }}
          />
        </div>
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={step.target}
            initial={reducedMotion ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -5 }}
            transition={{ duration: reducedMotion ? 0 : 0.14 }}
          >
            <h2 id="workspace-tour-title" className="text-base font-bold">{title}</h2>
            <p id="workspace-tour-description" className="mt-1.5 text-sm leading-relaxed text-[var(--fg-muted)]">{body}</p>
            {step.target === "settings" && (
              <button type="button" onClick={onApiGuide} className="mt-2 rounded text-sm font-semibold text-[var(--accent-600)] hover:underline">
                {isEn ? "Open API guide" : "Buka panduan API"}
              </button>
            )}
          </motion.div>
        </AnimatePresence>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          <button type="button" onClick={onClose} className="min-h-8 rounded px-1 text-xs font-semibold text-[var(--fg-muted)] hover:underline">
            {isEn ? "Skip tour" : "Lewati tur"}
          </button>
          <div className="flex gap-2">
            {index > 0 && (
              <button type="button" onClick={() => setIndex(index - 1)}
                aria-label={isEn ? "Previous step" : "Langkah sebelumnya"}
                className="grid size-8 place-items-center rounded-lg border border-[var(--border)] hover:bg-[var(--surface-muted)]">
                <ArrowLeft className="size-4" aria-hidden="true" />
              </button>
            )}
            <button type="button" ref={next} onClick={() => final ? onClose() : setIndex(index + 1)}
              className="flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-600)] px-3 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-500)]">
              {final ? (isEn ? "Finish" : "Selesai") : (isEn ? "Next" : "Lanjut")}
              {!final && <ArrowRight className="size-3.5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </motion.div>
    </dialog>
  );
}
