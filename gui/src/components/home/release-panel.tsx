"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { useTheme } from "next-themes";
import { useI18n } from "@/lib/i18n";
import { studioRequest } from "@/lib/studio-jobs";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HomePager } from "./home-pager";
import { UpdateDialog } from "./update-dialog";
import type { UpdateProgress } from "./update-progress";
import { ArrowRight, ArrowUpRight, Download, NotebookText, RefreshCw } from "lucide-react";

const RELEASES = "https://github.com/Jailbirdss/MiruTL/releases";
const APP_VERSION = process.env.NEXT_PUBLIC_MIRUTL_VERSION || "0.1.10";
const AUTO_INSTALL = "mirutl_auto_install";
const UPDATE_INTERVAL_MS = 15 * 60 * 1000;
const announcedVersions = new Set<string>();
const markUpdateShown = (version: string) => { announcedVersions.add(version); };

const NOTES = [
  {
    version: "0.1.10",
    en: [
      "The update dialog shows download speed and estimated time remaining. The estimate disappears while it waits for more data.",
      "Update downloads can continue on slow connections. If the server stops sending data for 75 seconds, MiruTL ends that download attempt.",
    ],
    id: [
      "Jendela pembaruan menampilkan kecepatan unduh dan perkiraan waktu tersisa. Perkiraan disembunyikan saat menunggu data.",
      "Unduhan tetap berjalan di koneksi lambat. Jika server berhenti mengirim data selama 75 detik, MiruTL mengakhiri percobaan unduhan tersebut.",
    ],
  },
  {
    version: "0.1.9",
    en: [
      "Temporary provider errors are retried up to twice before the app asks you to retry the page manually.",
      "When the installed runtime and models are compatible, MiruTL can download a smaller update and reuse them.",
    ],
    id: [
      "Gangguan sementara pada provider dicoba ulang hingga dua kali sebelum halaman bisa dicoba ulang secara manual.",
      "Jika runtime dan model yang terpasang cocok, MiruTL bisa mengunduh pembaruan yang lebih kecil dan memakai keduanya kembali.",
    ],
  },
  {
    version: "0.1.8",
    en: ["Support MiruTL through SociaBuzz from Indonesia or abroad. Find the link in the support banner and About."],
    id: ["Dukung MiruTL lewat SociaBuzz dari Indonesia atau luar negeri. Tautannya tersedia di banner dukungan dan menu Tentang."],
  },
  {
    version: "0.1.7",
    en: [
      "See live download progress and installation stages in MiruTL's update window.",
      "Notifications and provider errors follow the selected interface language.",
      "Custom glossaries start empty and existing saved terms are preserved.",
    ],
    id: [
      "Lihat progres unduhan dan tahap pemasangan di jendela pembaruan MiruTL.",
      "Notifikasi dan pesan kesalahan provider mengikuti bahasa antarmuka.",
      "Glosarium kustom mulai kosong dan istilah yang sudah tersimpan tetap tersedia.",
    ],
  },
  {
    version: "0.1.6",
    en: [
      "Preview translation history with thumbnails and choose how many recent jobs to show.",
      "Test providers with a sample translation and use local endpoints without a key when supported.",
      "Automatic update installation is opt-in and waits for active translation to finish.",
    ],
    id: [
      "Lihat thumbnail terjemahan dan atur jumlah pekerjaan terbaru di riwayat.",
      "Uji provider dengan contoh terjemahan dan gunakan endpoint lokal tanpa key jika didukung.",
      "Pemasangan update otomatis hanya berjalan jika diaktifkan dan setelah terjemahan selesai.",
    ],
  },
  {
    version: "0.1.5",
    en: ["Get a notification when a new version is available and choose when to install it.", "Follow the first-run Studio tour to find the import, language, and translation controls.", "The interface follows your device language by default."],
    id: ["Lihat pemberitahuan saat versi baru tersedia dan pilih kapan ingin memasangnya.", "Ikuti tur Studio untuk menemukan pilihan impor, bahasa, dan terjemahan.", "Bahasa tampilan mengikuti perangkat secara otomatis."],
  },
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
  const { resolvedTheme } = useTheme();
  const [{ index, direction }, setPage] = useState({ index: 0, direction: 1 });
  const reducedMotion = useReducedMotion();
  const [signed, setSigned] = useState(false);
  const [autoInstall, setAutoInstall] = useState(false);
  const [available, setAvailable] = useState<string | null>(null);
  const [installable, setInstallable] = useState(false);
  const [status, setStatus] = useState<"idle" | "checking" | "current" | "available" | "installing" | "error" | "busy">("idle");
  const automaticAttempt = useRef<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(null);
  const checking = useRef(false);
  const installing = useRef(false);
  const mounted = useRef(false);
  const previousAvailable = useRef<string | null>(null);
  const notes = available && !NOTES.some((note) => note.version === available)
    ? [{
        version: available,
        en: ["A newer release is ready. Open GitHub for the full changelog."],
        id: ["Rilis yang lebih baru sudah tersedia. Buka GitHub untuk membaca catatan lengkapnya."],
      }, ...NOTES]
    : NOTES;
  const pageIndex = Math.min(index, notes.length - 1);
  const releaseUrl = available ? RELEASES + "/tag/v" + encodeURIComponent(available) : RELEASES;
  const showPage = (next: number) => {
    if (next < 0 || next >= notes.length || next === pageIndex) return;
    setPage({ index: next, direction: next > pageIndex ? 1 : -1 });
  };

  const checkUpdate = useCallback(async (manual = false) => {
    if (checking.current || installing.current) return;
    checking.current = true;
    setStatus("checking");
    try {
      const ready = isTauri() && await invoke<boolean>("updater_ready");
      const checkPublicRelease = async () => ({ version: await checkGitHubRelease(), canInstall: false });
      const { version: resultVersion, canInstall } = ready
        ? await invoke<string | null>("check_mirutl_update")
            .then((version) => ({ version, canInstall: Boolean(version) }))
            .catch(checkPublicRelease)
        : await checkPublicRelease();
      if (!mounted.current) return;
      setSigned(ready);
      setAutoInstall(ready && localStorage.getItem(AUTO_INSTALL) === "true");
      const version = resultVersion?.replace(/^v/i, "") ?? null;
      if (version && version !== previousAvailable.current) {
        setPage({ index: 0, direction: -1 });
      }
      previousAvailable.current = version;
      setUpdateProgress(null);
      setAvailable(version);
      setInstallable(canInstall);
      if (!version) setNotice(null);
      else if (manual || !announcedVersions.has(version)) {
        setNotice(version);
      }
      setStatus(version ? "available" : "current");
    } catch {
      if (mounted.current) setStatus("error");
    } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const initial = isTauri() ? window.setTimeout(() => void checkUpdate(), 0) : undefined;
    const periodic = isTauri() ? window.setInterval(() => void checkUpdate(), UPDATE_INTERVAL_MS) : undefined;
    return () => {
      mounted.current = false;
      window.clearTimeout(initial);
      window.clearInterval(periodic);
    };
  }, [checkUpdate]);

  const install = useCallback(async (version: string, automatic = false) => {
    if (installing.current || checking.current) return;
    installing.current = true;
    onInstalling(true);
    setNotice(version);
    setUpdateProgress({ phase: "connecting" });
    setStatus("installing");
    let handedOff = false;
    try {
      const response = await studioRequest("/api/translation-status", { signal: AbortSignal.timeout(3000) });
      if ((await response.json()).running) {
        setUpdateProgress(null);
        if (automatic) setNotice(null);
        setStatus("busy");
        return;
      }
      if (automatic) automaticAttempt.current = version;
      const progress = new Channel<UpdateProgress>();
      progress.onmessage = (message) => setUpdateProgress(message);
      await invoke("install_mirutl_update", { version, lang, theme: resolvedTheme ?? "light", progress });
      handedOff = true;
    } catch (error) {
      setStatus("error");
      setUpdateProgress({ phase: "failed", detail: String(error) });
    } finally {
      if (!handedOff) {
        installing.current = false;
        onInstalling(false);
      }
    }
  }, [lang, onInstalling, resolvedTheme]);

  useEffect(() => {
    if (installable && autoInstall && available && status === "available" && canInstall && automaticAttempt.current !== available) {
      void install(available, true);
    }
  }, [installable, autoInstall, available, status, canInstall, install]);

  useEffect(() => {
    if (!installable || !autoInstall || !available || !canInstall || status !== "busy") return;
    const controller = new AbortController();
    const interval = window.setInterval(async () => {
      try {
        const response = await studioRequest("/api/translation-status", {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(2500)]),
        });
        if (!(await response.json()).running && !controller.signal.aborted) {
          setStatus((current) => current === "busy" ? "available" : current);
        }
      } catch {
        // Keep waiting while the backend is unreachable.
      }
    }, 3000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [installable, autoInstall, available, canInstall, status]);

  const statuses = {
    idle: "",
    checking: isEn ? "Checking GitHub Releases…" : "Memeriksa GitHub Releases…",
    current: isEn ? "You’re on the latest version." : "Versi terpasang sudah terbaru.",
    available: "",
    installing: isEn ? "Downloading and verifying the installer…" : "Mengunduh dan memverifikasi installer…",
    error: isEn ? "Update check or installation failed." : "Pemeriksaan atau pemasangan pembaruan gagal.",
    busy: isEn ? "The backend is still translating. Check again when it finishes." : "Backend masih menerjemahkan. Periksa lagi setelah selesai.",
  };

  const selected = notes[pageIndex];
  const busyMessage = installable && !canInstall
    ? (isEn ? "Finish or clear the current job before installing." : "Selesaikan pekerjaan atau kosongkan antrean sebelum memasang.")
    : undefined;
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
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">v{selected.version}</h3>
              {available === selected.version && (
                <span className="rounded-md bg-[var(--accent-50)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-600)]">{isEn ? "NEW" : "BARU"}</span>
              )}
            </div>
            <ul className="studio-notes">
              {(isEn ? selected.en : selected.id).map((note) => <li key={note}>{note}</li>)}
            </ul>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mt-2">
        <HomePager label={heading} index={pageIndex} count={notes.length} onChange={showPage} />
      </div>

      <div className="mt-5 border-t border-[var(--border)] pt-3">
        {available && (
          <div className="mb-3 rounded-xl border border-[var(--accent-300)] bg-[var(--accent-50)] p-3">
            <p className="text-sm font-semibold">{isEn ? "Update to" : "Perbarui ke"} v{available}</p>
            <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-[var(--fg-muted)]">
              {isEn ? "Installed" : "Terpasang"} v{APP_VERSION} <ArrowRight className="size-3" aria-hidden="true" /> v{available}
            </p>
            {installable && (
              <button type="button" disabled={!canInstall || status === "checking" || status === "installing"} onClick={() => void install(available)}
                className="mt-2.5 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-600)] px-2 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-500)] disabled:opacity-60">
                <Download className="size-3.5 shrink-0" aria-hidden="true" />
                {isEn ? "Install update" : "Pasang pembaruan"}
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button type="button" onClick={() => void checkUpdate(true)} disabled={status === "checking" || status === "installing"}
            className="studio-text-button text-[var(--accent-600)]">
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {isEn ? "Check for updates" : "Periksa pembaruan"}
          </button>
          <a href={releaseUrl} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--fg-muted)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--fg)]">
            GitHub <ArrowUpRight className="size-3" aria-hidden="true" />
          </a>
        </div>
        {signed && (
          <label className="mt-3 flex items-start gap-2 text-xs text-[var(--fg-muted)]">
            <input type="checkbox" className="mt-0.5" checked={autoInstall} disabled={status === "installing"} onChange={(event) => {
              setAutoInstall(event.target.checked);
              localStorage.setItem(AUTO_INSTALL, String(event.target.checked));
            }} />
            {isEn ? "Install updates automatically when available" : "Pasang pembaruan otomatis jika tersedia"}
          </label>
        )}
        {status !== "available" && !(autoInstall && status === "busy") && statuses[status] && (
          <p role="status" className="mt-2 text-xs text-[var(--fg-muted)]">{statuses[status]}</p>
        )}
      </div>
      {notice && notice === available && (
        <UpdateDialog key={notice}
          current={APP_VERSION} available={notice} releaseUrl={releaseUrl}
          installable={installable} canInstall={canInstall && status !== "checking"} installing={status === "installing"}
          statusMessage={status === "installing" || status === "error" || (!autoInstall && status === "busy") ? statuses[status] : autoInstall ? undefined : busyMessage}
          progress={updateProgress}
          onInstall={() => void install(notice)} onLater={() => { setNotice(null); setUpdateProgress(null); }} onShown={markUpdateShown}
        />
      )}
    </section>
  );
}
