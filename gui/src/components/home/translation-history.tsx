"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, History, ImageIcon, Settings, Trash2 } from "lucide-react";
import { HomePager } from "./home-pager";
import { useI18n } from "@/lib/i18n";
import { BACKEND_URL, studioRequest, type JobSummary } from "@/lib/studio-jobs";

const PAGE_SIZE = 4;
const HISTORY_LIMIT_KEY = "mirutl_history_display_limit";
const HISTORY_LIMITS = ["4", "8", "12", "20", "all"] as const;
type HistoryLimit = (typeof HISTORY_LIMITS)[number];

interface TranslationHistoryProps {
  onOpenJob: (id: string, resume: boolean) => Promise<void>;
}

export function TranslationHistory({ onOpenJob }: TranslationHistoryProps) {
  const { lang } = useI18n();
  const isEn = lang === "en";
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [revision, setRevision] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyLimit, setHistoryLimit] = useState<HistoryLimit>("4");
  const dateFormat = new Intl.DateTimeFormat(isEn ? "en" : "id-ID", { dateStyle: "medium", timeStyle: "short" });

  useEffect(() => {
    const storedLimit = localStorage.getItem(HISTORY_LIMIT_KEY);
    const savedLimit = HISTORY_LIMITS.find((limit) => limit === storedLimit);
    if (savedLimit) setHistoryLimit(savedLimit);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    studioRequest("/api/jobs", { signal: controller.signal })
      .then((response) => response.json())
      .then(setJobs)
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(isEn ? "Could not load translation history." : "Riwayat terjemahan gagal dimuat.");
        }
      });
    return () => controller.abort();
  }, [isEn, revision]);

  const handleOpen = async (job: JobSummary) => {
    setError("");
    setBusy(job.id);
    try {
      await onOpenJob(job.id, job.finished < job.total);
    } catch (error) {
      console.error("Could not open the saved translation", error);
      setError(isEn ? "Could not open the saved translation." : "Gagal membuka terjemahan tersimpan.");
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (id: string) => {
    setError("");
    setBusy(id);
    try {
      await studioRequest(`/api/jobs/${id}`, { method: "DELETE" });
      setJobs((previous) => previous?.filter((job) => job.id !== id) ?? null);
      setDeleteId(null);
    } catch (error) {
      console.error("Could not delete the saved translation", error);
      setError(isEn ? "Could not delete the saved translation." : "Gagal menghapus terjemahan tersimpan.");
    } finally {
      setBusy(null);
    }
  };

  const visibleJobs = historyLimit === "all" ? (jobs ?? []) : (jobs ?? []).slice(0, Number(historyLimit));
  const pageCount = Math.ceil(visibleJobs.length / PAGE_SIZE);
  const activePage = Math.min(pageIndex, Math.max(pageCount - 1, 0));
  const heading = isEn ? "Translation history" : "Riwayat terjemahan";
  const settingsLabel = isEn ? "History settings" : "Pengaturan riwayat";

  return (
    <section className="studio-rail" aria-labelledby="studio-history-title">
      <div className="studio-rail-heading">
        <div className="studio-rail-title">
          <span className="studio-rail-icon"><History className="size-4" aria-hidden="true" /></span>
          <h2 id="studio-history-title">{heading}</h2>
        </div>
        <div className="flex items-center gap-1.5">
          {jobs && jobs.length > 0 && <span className="studio-version">{jobs.length}</span>}
          <button type="button" className="studio-icon-button" aria-label={settingsLabel} title={settingsLabel}
            aria-expanded={settingsOpen} aria-controls="studio-history-settings"
            onClick={() => setSettingsOpen((open) => !open)}>
            <Settings className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div id="studio-history-settings" hidden={!settingsOpen}
        className="mb-3 rounded-[10px] bg-[var(--surface-muted)] p-2.5">
        <p id="studio-history-limit-label" className="mb-2 text-xs font-medium">
          {isEn ? "Recent jobs to show" : "Jumlah riwayat yang ditampilkan"}
        </p>
        <div role="group" aria-labelledby="studio-history-limit-label" className="flex flex-wrap gap-1">
          {HISTORY_LIMITS.map((limit) => (
            <button key={limit} type="button" aria-pressed={limit === historyLimit}
              className="min-h-8 rounded-md border border-transparent px-2 text-xs hover:bg-[var(--surface)] aria-pressed:border-[var(--accent-300)] aria-pressed:bg-[var(--surface)] aria-pressed:text-[var(--accent-600)]"
              onClick={() => {
                setHistoryLimit(limit);
                setPageIndex(0);
                localStorage.setItem(HISTORY_LIMIT_KEY, limit);
              }}>
              {limit === "all" ? (isEn ? "All" : "Semua") : limit}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="mb-2 text-xs text-[var(--error)]">{error}</p>}
      {error && !jobs && (
        <button type="button" className="studio-text-button" onClick={() => {
          setError("");
          setRevision((value) => value + 1);
        }}>{isEn ? "Reload" : "Muat ulang"}</button>
      )}
      {!jobs && !error && <p role="status" className="text-xs text-[var(--fg-muted)]">{isEn ? "Loading…" : "Memuat…"}</p>}
      {jobs?.length === 0 && (
        <p className="studio-history-empty text-sm leading-relaxed text-[var(--fg-muted)]">
          {isEn ? "No saved translations yet." : "Belum ada terjemahan tersimpan."}
        </p>
      )}
      <ul className="divide-y divide-[var(--border)]">
        {visibleJobs.slice(activePage * PAGE_SIZE, (activePage + 1) * PAGE_SIZE).map((job) => (
          <li key={job.id} className="flex gap-2.5 py-3 first:pt-0">
            <div className="relative grid h-16 w-12 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-subtle)]">
              <ImageIcon className="size-4" aria-hidden="true" />
              {/* The local backend serves a pre-sized preview. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${BACKEND_URL}/api/jobs/${job.id}/thumbnail`} alt="" width={48} height={64}
                className="absolute inset-0 size-full bg-[var(--surface-muted)] object-contain"
                onError={(event) => { event.currentTarget.hidden = true; }} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-medium">{job.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
                {job.source.toUpperCase()} → {job.target.toUpperCase()} · {job.finished}/{job.total}
                <br />
                <time dateTime={job.createdAt}>{dateFormat.format(new Date(job.createdAt))}</time>
              </p>
              {deleteId === job.id ? (
                <div className="mt-2 text-xs">
                  <p className="mb-2">{isEn ? "Delete this job and its images?" : "Hapus pekerjaan ini beserta gambarnya?"}</p>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" disabled={busy !== null} onClick={() => void handleDelete(job.id)}
                      className="studio-text-button text-[var(--error)]">{isEn ? "Delete" : "Hapus"}</button>
                    <button type="button" disabled={busy !== null} onClick={() => setDeleteId(null)}
                      className="studio-text-button">{isEn ? "Cancel" : "Batal"}</button>
                  </div>
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap items-center justify-between">
                  <button type="button" disabled={busy !== null} onClick={() => void handleOpen(job)}
                    className="studio-text-button text-[var(--accent-600)]">
                    {job.finished < job.total ? (isEn ? "Resume" : "Lanjutkan") : (isEn ? "Open result" : "Buka hasil")}
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" disabled={busy !== null} onClick={() => setDeleteId(job.id)}
                    className="studio-icon-button" aria-label={isEn ? "Delete job" : "Hapus pekerjaan"}>
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      <HomePager label={heading} index={activePage} count={pageCount} onChange={setPageIndex} />
    </section>
  );
}
