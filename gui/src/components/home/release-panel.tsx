"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useI18n } from "@/lib/i18n";
import { studioRequest } from "@/lib/studio-jobs";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HomePager } from "./home-pager";
import { ArrowUpRight, NotebookText, RefreshCw } from "lucide-react";

const RELEASES = "https://github.com/Jailbirdss/MiruTL/releases";
const APP_VERSION = process.env.NEXT_PUBLIC_MIRUTL_VERSION || "0.1.4";
const AUTO_INSTALL = "mirutl_auto_install";

const NOTES = [
  {
    version: "0.1.4",
    en: [
      "Save translations locally and resume from the first unfinished page.",
      "Import separate ZIP or CBZ comics, or paste images with Ctrl+V.",
      "See live progress and provider errors. Clear temporary files automatically.",
      "Browse release notes and install signed updates from the app.",
    ],
    id: [
      "Simpan terjemahan lokal dan lanjutkan dari halaman yang belum selesai.",
      "Impor beberapa komik ZIP atau CBZ, atau tempel gambar dengan Ctrl+V.",
      "Lihat progres dan kesalahan provider. File sementara bisa dibersihkan otomatis.",
      "Geser catatan versi dan pasang pembaruan bertanda tangan dari aplikasi.",
    ],
  },
  {
    version: "0.1.3",
    en: [
      "Aligned original and translated layers in Compare, including results with older LaMa padding.",
      "Single-image, ZIP, and CBZ exports use the actual image format and extension.",
      "Released a Windows x64 installer with a verified checksum.",
    ],
    id: [
      "Posisi gambar asli dan hasil di mode Bandingkan selaras, termasuk hasil LaMa lama.",
      "Ekspor gambar, ZIP, dan CBZ memakai format dan ekstensi gambar sebenarnya.",
      "Installer Windows x64 dirilis dengan checksum yang diverifikasi.",
    ],
  },
  {
    version: "0.1.2",
    en: [
      "Added a Windows desktop shell and installer with reusable model downloads.",
      "Added the OpenRouter setup guide and per-provider settings.",
      "Connection tests use the selected OpenRouter or Custom Endpoint model.",
      "Separated prompt templates and improved draft restoration after restart.",
    ],
    id: [
      "Aplikasi desktop dan installer Windows memakai ulang model yang sudah diunduh.",
      "Panduan OpenRouter dan pengaturan terpisah untuk setiap provider.",
      "Uji koneksi memakai model yang dipilih untuk OpenRouter atau Custom Endpoint.",
      "Template prompt dipisahkan dan pemulihan draft diperbaiki.",
    ],
  },
];

function stableVersion(version: string) {
  return /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number);
}

function isNewer(version: string) {
  const candidate = stableVersion(version);
  const installed = stableVersion(APP_VERSION);
  if (!candidate || !installed) return false;
  for (const [index, number] of candidate.entries()) {
    if (number !== installed[index]) return number > installed[index];
  }
  return false;
}

async function checkGitHubRelease() {
  const response = await fetch("https://api.github.com/repos/Jailbirdss/MiruTL/releases/latest", {
    headers: { Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("GitHub release check failed");
  const release = await response.json();
  return typeof release.tag_name === "string" && isNewer(release.tag_name) ? release.tag_name : null;
}

export function ReleasePanel({ canInstall, onInstalling }: {canInstall: boolean; onInstalling: (value: boolean) => void}) {
  const { lang } = useI18n();
  const isEn = lang === "en";
  const [{ index, direction }, setPage] = useState({ index: 0, direction: 1 });
  const reducedMotion = useReducedMotion();
  const showPage = (next: number) => {
    if (next < 0 || next >= NOTES.length || next === index) return;
    setPage({ index: next, direction: next > index ? 1 : -1 });
  };
  const [signed, setSigned] = useState(false);
  const [autoInstall, setAutoInstall] = useState(false);
  const [available, setAvailable] = useState<string | null>(null);
  const [installable, setInstallable] = useState(false);
  const [status, setStatus] = useState<"idle" | "checking" | "current" | "available" | "installing" | "error" | "busy">("idle");
  const automaticAttempt = useRef<string | null>(null);
  const checkedOnMount = useRef(false);

  const checkUpdate = useCallback(async () => {
    setStatus("checking");
    setAvailable(null);
    setInstallable(false);
    try {
      const ready = isTauri() && await invoke<boolean>("updater_ready");
      setSigned(ready);
      if (ready) setAutoInstall(localStorage.getItem(AUTO_INSTALL) === "true");
      const version = ready
        ? await invoke<string | null>("check_mirutl_update").then((version) => {
            setInstallable(Boolean(version));
            return version;
          }).catch(checkGitHubRelease)
        : await checkGitHubRelease();
      setAvailable(version);
      setStatus(version ? "available" : "current");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (isTauri() && !checkedOnMount.current) {
      checkedOnMount.current = true;
      queueMicrotask(() => void checkUpdate());
    }
  }, [checkUpdate]);

  const install = useCallback(async (version: string) => {
    onInstalling(true);
    setStatus("installing");
    try {
      const response = await studioRequest("/api/translation-status", { signal: AbortSignal.timeout(3000) });
      if ((await response.json()).running) {
        setStatus("busy");
        return;
      }
      await invoke("install_mirutl_update", { version });
    } catch {
      setStatus("error");
    } finally {
      onInstalling(false);
    }
  }, [onInstalling]);

  useEffect(() => {
    if (installable && autoInstall && available && status === "available" && canInstall && automaticAttempt.current !== available) {
      automaticAttempt.current = available;
      void install(available);
    }
  }, [installable, autoInstall, available, status, canInstall, install]);

  const statuses = {
    idle: "",
    checking: isEn ? "Checking GitHub Releases…" : "Memeriksa GitHub Releases…",
    current: isEn ? "You’re on the latest version." : "Versi terpasang sudah terbaru.",
    available: isEn ? `Update ${available} is available.` : `Pembaruan ${available} tersedia.`,
    installing: isEn ? "Downloading and verifying the installer…" : "Mengunduh dan memverifikasi installer…",
    error: isEn ? "Update check or installation failed." : "Pemeriksaan atau pemasangan pembaruan gagal.",
    busy: isEn ? "The backend is still translating. Check again when it finishes." : "Backend masih menerjemahkan. Periksa lagi setelah selesai.",
  };

  const selected = NOTES[index];
  const heading = isEn ? "Release notes" : "Catatan versi";

  return (
    <section className="studio-rail" aria-labelledby="studio-release-title">
      <div className="studio-rail-heading">
        <div className="studio-rail-title">
          <span className="studio-rail-icon"><NotebookText className="size-4" aria-hidden="true" /></span>
          <h2 id="studio-release-title">{heading}</h2>
        </div>
        <span className="studio-version">v{APP_VERSION}</span>
      </div>

      <div className="touch-pan-y overflow-hidden rounded-[10px] bg-[var(--surface-muted)] px-3 py-3">
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={selected.version}
            initial={reducedMotion ? false : { opacity: 0, x: direction * 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, x: direction * -16 }}
            transition={{ duration: reducedMotion ? 0 : 0.16 }}
            onPanEnd={(_, info) => {
              const { x, y } = info.offset;
              if (Math.abs(x) >= 36 && Math.abs(x) > Math.abs(y)) {
                showPage(index + (x < 0 ? 1 : -1));
              }
            }}
            aria-live="polite"
          >
            <h3 className="mb-2 text-sm font-semibold">v{selected.version}</h3>
            <ul className="studio-notes">
              {(isEn ? selected.en : selected.id).map((note) => <li key={note}>{note}</li>)}
            </ul>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mt-2">
        <HomePager label={heading} index={index} count={NOTES.length} onChange={showPage} />
      </div>

      <div className="mt-5 border-t border-[var(--border)] pt-3">
        <div className="flex flex-wrap gap-x-3 gap-y-2">
          <button type="button" onClick={() => void checkUpdate()} disabled={status === "checking" || status === "installing"}
            className="studio-text-button text-[var(--accent-600)]">
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {isEn ? "Check for updates" : "Periksa pembaruan"}
          </button>
          {installable && available && status === "available" && (
            <button type="button" disabled={!canInstall} onClick={() => void install(available)} className="studio-text-button">
              {isEn ? "Install update" : "Pasang pembaruan"}
            </button>
          )}
          <a href={RELEASES} target="_blank" rel="noreferrer" className="studio-text-button">
            GitHub <ArrowUpRight className="size-3" aria-hidden="true" />
          </a>
        </div>
        {signed && (
          <label className="mt-3 flex items-start gap-2 text-xs text-[var(--fg-muted)]">
            <input type="checkbox" className="mt-0.5" checked={autoInstall} disabled={status === "installing"} onChange={(event) => {
              setAutoInstall(event.target.checked);
              localStorage.setItem(AUTO_INSTALL, String(event.target.checked));
            }} />
            {isEn ? "Install updates automatically when idle" : "Pasang pembaruan otomatis saat aplikasi idle"}
          </label>
        )}
        {statuses[status] && <p role="status" className="mt-2 text-xs text-[var(--fg-muted)]">{statuses[status]}</p>}
      </div>
    </section>
  );
}
