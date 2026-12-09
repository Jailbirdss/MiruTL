"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Download, LoaderCircle, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { UpdateProgressCard, type UpdateProgress } from "./update-progress";

interface UpdateDialogProps {
  current: string;
  available: string;
  releaseUrl: string;
  installable: boolean;
  canInstall: boolean;
  installing: boolean;
  statusMessage?: string;
  progress: UpdateProgress | null;
  onInstall: () => void;
  onLater: () => void;
  onShown: (version: string) => void;
}

export function UpdateDialog({
  current, available, releaseUrl, installable, canInstall, installing, statusMessage, progress, onInstall, onLater, onShown,
}: UpdateDialogProps) {
  const { lang } = useI18n();
  const isEn = lang === "en";
  const reduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const openWhenClear = () => {
      if (dialog.open || document.querySelector("dialog[open], [data-settings-dialog]")) return;
      dialog.showModal();
      setVisible(true);
      onShown(available);
    };
    const observer = new MutationObserver(openWhenClear);
    // Let the first-run walkthrough take focus before presenting the update.
    const timer = window.setTimeout(() => {
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
      openWhenClear();
    }, 500);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      if (dialog.open) dialog.close();
    };
  }, [available, onShown]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (installing && dialog && !dialog.open && !document.querySelector("dialog[open], [data-settings-dialog]")) {
      dialog.showModal();
      setVisible(true);
      onShown(available);
    }
  }, [available, installing, onShown]);

  return (
    <dialog ref={dialogRef} aria-labelledby={progress ? "update-progress-title" : "update-dialog-title"}
      aria-describedby={progress ? "update-progress-description" : "update-dialog-description"}
      onCancel={(event) => { event.preventDefault(); if (!installing) onLater(); }}
      className="m-auto max-h-[calc(100dvh-32px)] w-[min(35rem,calc(100vw-32px))] max-w-none overflow-y-auto rounded-[22px] border-0 bg-transparent p-0 text-[var(--fg)] backdrop:bg-[#211831]/65">
      {visible && progress && (
        <UpdateProgressCard lang={lang} current={current} version={available} progress={progress}
          onClose={onLater} onRetry={canInstall && !installing ? onInstall : undefined} />
      )}
      {visible && !progress && (
        <motion.div initial={reduceMotion ? false : { opacity: 0, scale: 0.98, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
          <button type="button" onClick={onLater} aria-label={isEn ? "Close update dialog" : "Tutup dialog pembaruan"}
            className="absolute right-3 top-3 grid size-8 place-items-center rounded-full text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent-600)]">
            <X className="size-4" aria-hidden="true" />
          </button>
          <div className="px-6 pb-6 pt-8 text-center sm:px-9">
            <span className="mx-auto grid size-14 place-items-center rounded-[18px] bg-[var(--accent-50)] text-[var(--accent-600)]">
              <Download className="size-6" aria-hidden="true" />
            </span>
            <h2 id="update-dialog-title" className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
              {isEn ? "MiruTL has an update" : "Ada pembaruan MiruTL"}
            </h2>
            <p id="update-dialog-description" className="mt-2 text-sm leading-relaxed text-[var(--fg-muted)]">
              {isEn ? "A new version is ready. You can update now or continue working." : "Versi baru sudah siap. Kamu bisa memperbarui sekarang atau lanjut bekerja."}
            </p>
            <div className="mx-auto mt-5 flex max-w-xs items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
              <div className="flex-1"><p className="text-xs text-[var(--fg-muted)]">{isEn ? "Installed" : "Terpasang"}</p><b className="text-sm">v{current}</b></div>
              <ArrowRight className="size-4 shrink-0 text-[var(--fg-muted)]" aria-hidden="true" />
              <div className="flex-1"><p className="text-xs font-medium text-[var(--accent-600)]">{isEn ? "Available" : "Tersedia"}</p><b>v{available}</b></div>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {installable ? (
                <button type="button" onClick={onInstall} disabled={!canInstall || installing}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--accent-600)] px-4 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-500)] disabled:opacity-55">
                  {installing ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
                  {installing ? (isEn ? "Installing…" : "Memasang…") : (isEn ? "Install update" : "Pasang pembaruan")}
                </button>
              ) : (
                <a href={releaseUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--accent-600)] px-4 text-sm font-semibold text-[var(--accent-fg)]">
                  {isEn ? "Open download page" : "Buka halaman unduhan"} <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
              )}
              <button type="button" onClick={onLater} className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold hover:bg-[var(--surface-muted)]">
                {isEn ? "Later" : "Nanti"}
              </button>
            </div>
            {statusMessage && <p role="status" className="mt-3 text-xs leading-relaxed text-[var(--fg-muted)]">{statusMessage}</p>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-muted)] px-6 py-3.5 text-xs sm:px-9">
            <span className="text-[var(--fg-muted)]">{isEn ? "See what changed in this version." : "Lihat apa saja yang berubah di versi ini."}</span>
            <a href={releaseUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[var(--accent-600)] hover:underline">
              {isEn ? "Release notes" : "Catatan versi"} <ArrowUpRight className="size-3" aria-hidden="true" />
            </a>
          </div>
        </motion.div>
      )}
    </dialog>
  );
}
