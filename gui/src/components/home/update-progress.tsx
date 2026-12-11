"use client";

import { ArrowRight, Check, CircleAlert, Download, LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import type { Lang } from "@/lib/i18n";

const stages = {
  en: {
    connecting: ["Connecting to GitHub", "Checking the signed update before downloading."],
    fallback: ["Preparing the full update", "The smaller package could not be used. Downloading the full installer instead."],
    downloading: ["Downloading update", "Keep MiruTL open while the installer downloads."],
    verifying: ["Verifying update", "Checking that the installer matches its Tauri signature."],
    preparing: ["Preparing to install", "MiruTL will reopen automatically after installation."],
    installing: ["Installing update", "MiruTL Setup is replacing the application files."],
    extracting: ["Extracting the backend", "The local translation runtime is being unpacked."],
    extracting_app: ["Preparing application files", "The installed runtime and models are being reused."],
    models: ["Preparing OCR and inpainting models", "Existing models are checked before any missing files are downloaded."],
    finishing: ["Finishing installation", "MiruTL Setup is completing the update."],
    restarting: ["Opening MiruTL", "Starting the updated application."],
    complete: ["Update installed", "The updated MiruTL is opening."],
    failed: ["Could not complete the update", "Try the update again or use the installer from GitHub Releases."],
  },
  id: {
    connecting: ["Menghubungi GitHub", "Memeriksa pembaruan bertanda tangan sebelum mengunduh."],
    fallback: ["Menyiapkan pembaruan lengkap", "Paket ringan tidak bisa dipakai. MiruTL akan mengunduh installer lengkap."],
    downloading: ["Mengunduh pembaruan", "Biarkan MiruTL terbuka selama installer diunduh."],
    verifying: ["Memverifikasi pembaruan", "Memeriksa kecocokan installer dengan tanda tangan Tauri."],
    preparing: ["Menyiapkan pemasangan", "MiruTL akan terbuka kembali setelah pemasangan selesai."],
    installing: ["Memasang pembaruan", "MiruTL Setup sedang mengganti file aplikasi."],
    extracting: ["Mengekstrak backend", "Runtime terjemahan lokal sedang diekstrak."],
    extracting_app: ["Menyiapkan file aplikasi", "Runtime dan model yang sudah terpasang dipakai kembali."],
    models: ["Menyiapkan model OCR dan inpainting", "Model yang sudah ada diperiksa sebelum mengunduh file yang kurang."],
    finishing: ["Menyelesaikan pemasangan", "MiruTL Setup sedang menuntaskan pembaruan."],
    restarting: ["Membuka MiruTL", "Menjalankan aplikasi yang sudah diperbarui."],
    complete: ["Pembaruan terpasang", "MiruTL versi baru sedang dibuka."],
    failed: ["Pembaruan gagal diselesaikan", "Coba lagi atau gunakan installer dari GitHub Releases."],
  },
} as const;

export interface UpdateProgress {
  phase: keyof typeof stages.en;
  received?: number;
  total?: number | null;
  model?: number | null;
  models?: number | null;
  detail?: string;
}

const track = ["downloading", "verifying", "installing", "restarting"] as const;
const stepIndex: Record<UpdateProgress["phase"], number> = {
  connecting: 0, fallback: 0, downloading: 0, verifying: 1, preparing: 2, installing: 2,
  extracting: 2, extracting_app: 2, models: 2, finishing: 2, restarting: 3, complete: 4, failed: -1,
};

function DownloadMetrics({ lang, received, total }: { lang: Lang; received: number; total?: number | null }) {
  const [measurement, setMeasurement] = useState<{ bytes: number; bytesPerSecond: number } | null>(null);
  const readReceived = useEffectEvent(() => received);

  useEffect(() => {
    const samples = [{ time: performance.now(), bytes: readReceived() }];
    const timer = window.setInterval(() => {
      const time = performance.now();
      const bytes = readReceived();
      if (bytes < samples[samples.length - 1].bytes) {
        samples.splice(0, samples.length, { time, bytes });
        setMeasurement(null);
        return;
      }

      while (samples.length > 1 && samples[1].time <= time - 5000) samples.shift();
      const oldest = samples[0];
      const bytesPerSecond = (bytes - oldest.bytes) * 1000 / (time - oldest.time);
      setMeasurement({ bytes, bytesPerSecond });
      samples.push({ time, bytes });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!measurement) return null;

  const { bytes, bytesPerSecond } = measurement;
  const isEn = lang === "en";
  const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const useMiB = bytesPerSecond >= 1024 ** 2;
  const speed = `${format.format(bytesPerSecond / (useMiB ? 1024 ** 2 : 1024))} ${useMiB ? "MiB/s" : "KiB/s"}`;
  const secondsLeft = bytesPerSecond > 0 && total && total > bytes
    ? (total - bytes) / bytesPerSecond : null;
  let estimate: string | null = null;
  if (secondsLeft !== null) {
    const unit = secondsLeft >= 3600 ? "hour" : secondsLeft >= 60 ? "minute" : "second";
    const secondsPerUnit = unit === "hour" ? 3600 : unit === "minute" ? 60 : 1;
    const duration = new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "long" })
      .format(Math.ceil(secondsLeft / secondsPerUnit));
    estimate = isEn ? `About ${duration} left` : `Sekitar ${duration} lagi`;
  }

  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums text-[var(--fg-muted)]">
      <span>{speed}</span>
      {bytesPerSecond === 0
        ? <span>{isEn ? "Waiting for download data…" : "Menunggu data unduhan…"}</span>
        : estimate && <span>{estimate}</span>}
    </div>
  );
}

export function UpdateProgressCard({ lang, version, current, progress, onClose, onRetry }: {
  lang: Lang;
  version: string;
  current?: string;
  progress: UpdateProgress;
  onClose?: () => void;
  onRetry?: () => void;
}) {
  const isEn = lang === "en";
  const { phase, total, received, model, models, detail } = progress;
  const [title, description] = stages[lang][phase];
  const currentStep = stepIndex[phase];
  const failed = phase === "failed";
  const complete = phase === "complete";
  const percent = phase === "downloading" && total && received !== undefined
    ? Math.min(100, Math.floor((received / total) * 100)) : null;
  const format = new Intl.NumberFormat(isEn ? "en" : "id", { maximumFractionDigits: 1 });
  const mib = (bytes: number) => format.format(bytes / 1024 ** 2);
  const downloadSize = phase === "downloading" && received !== undefined
    ? `${mib(received)}${total ? ` / ${mib(total)}` : ""} MiB` : null;
  const phases = isEn ? ["Download", "Verify", "Install", "Reopen"] : ["Unduh", "Verifikasi", "Pasang", "Buka lagi"];
  const Icon = failed ? CircleAlert : complete ? Check : phase === "verifying" ? ShieldCheck : currentStep === 0 ? Download : RefreshCw;

  return (
    <div className="overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-xl">
      <div className="px-6 pb-6 pt-7 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-[var(--accent-50)] text-[var(--accent-600)]">
              <Icon className="size-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--fg-muted)]">MiruTL Studio</p>
              <h2 id="update-progress-title" className="mt-0.5 text-xl font-semibold tracking-tight sm:text-2xl">{title}</h2>
            </div>
          </div>
          <span className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-2.5 py-1.5 font-mono text-xs text-[var(--fg-muted)]">
            {current && <>v{current}<ArrowRight className="size-3" aria-hidden="true" /></>}
            <strong className="text-[var(--accent-600)]">v{version}</strong>
          </span>
        </div>
        <p id="update-progress-description" className="mt-4 text-sm leading-relaxed text-[var(--fg-muted)]">{description}</p>
        {!failed && (
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-3 text-xs font-medium tabular-nums">
              <span className="text-[var(--fg-muted)]">
                {downloadSize ?? (phase === "models" && model && models
                  ? (isEn ? `Model ${model} of ${models}` : `Model ${model} dari ${models}`)
                  : (complete ? (isEn ? "Complete" : "Selesai") : (isEn ? "In progress" : "Sedang berjalan")))}
              </span>
              {percent !== null && <strong className="text-sm text-[var(--accent-600)]">{percent}%</strong>}
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-muted)]" role="progressbar"
              aria-label={title} aria-valuenow={percent ?? (complete ? 100 : undefined)}>
              {percent !== null || complete
                ? <div className="h-full rounded-full bg-[var(--accent-600)] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${complete ? 100 : percent}%` }} />
                : <div className="mirutl-update-indeterminate h-full w-1/3 rounded-full bg-[var(--accent-600)]" />}
            </div>
            {phase === "downloading" && received !== undefined && (
              <DownloadMetrics lang={lang} received={received} total={total} />
            )}
          </div>
        )}
        {failed && detail && (
          <details className="mt-4 text-xs text-[var(--fg-muted)]">
            <summary className="cursor-pointer">{isEn ? "Technical details" : "Detail teknis"}</summary>
            <p className="mt-2 break-words font-mono">{detail}</p>
          </details>
        )}
        {failed && (
          <div className="mt-5 flex flex-wrap gap-2">
            {onRetry && <button type="button" onClick={onRetry} className="rounded-lg bg-[var(--accent-600)] px-4 py-2 text-sm font-medium text-[var(--accent-fg)]">{isEn ? "Retry" : "Coba lagi"}</button>}
            {onClose && <button type="button" onClick={onClose} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium">{isEn ? "Close" : "Tutup"}</button>}
          </div>
        )}
      </div>
      {!failed && (
        <div className="border-t border-[var(--border)] bg-[var(--surface-muted)] px-6 py-4 sm:px-8">
          <ol className="grid grid-cols-4 gap-2 text-[11px] font-medium sm:text-xs">
            {track.map((step, index) => (
              <li key={step} aria-current={index === currentStep ? "step" : undefined}
                className={`flex min-w-0 flex-wrap items-center gap-1.5 ${index <= currentStep ? "text-[var(--accent-600)]" : "text-[var(--fg-muted)]"}`}>
                <span className="grid size-5 shrink-0 place-items-center rounded-full border border-current">
                  {index < currentStep ? <Check className="size-3" aria-hidden="true" />
                    : index === currentStep ? <LoaderCircle className="size-3 motion-safe:animate-spin" aria-hidden="true" />
                    : <span aria-hidden="true" className="text-[10px]">{index + 1}</span>}
                </span>
                {phases[index]}
              </li>
            ))}
          </ol>
          <div className="mt-3 flex items-center justify-between gap-3 text-xs text-[var(--fg-muted)]">
            <p role="status">{complete ? (isEn ? "You can close this window." : "Jendela ini boleh ditutup.") : (isEn ? "Keep this window open until the update finishes." : "Biarkan jendela ini terbuka sampai pembaruan selesai.")}</p>
            {complete && onClose && <button type="button" className="studio-text-button shrink-0 font-semibold" onClick={onClose}>{isEn ? "Close" : "Tutup"}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
