"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, History, Trash2 } from "lucide-react";
import { HomePager } from "./home-pager";
import { useI18n } from "@/lib/i18n";
import { studioRequest, type JobSummary } from "@/lib/studio-jobs";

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
  const dateFormat = new Intl.DateTimeFormat(isEn ? "en" : "id-ID", { dateStyle: "medium", timeStyle: "short" });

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
      setError(error instanceof Error ? error.message : String(error));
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
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  };

  const pageSize = 4;
  const pageCount = Math.ceil((jobs?.length ?? 0) / pageSize);
  const activePage = Math.min(pageIndex, Math.max(pageCount - 1, 0));
  const heading = isEn ? "Translation history" : "Riwayat terjemahan";

  return (
    <section className="studio-rail" aria-labelledby="studio-history-title">
      <div className="studio-rail-heading">
        <div className="studio-rail-title">
          <span className="studio-rail-icon"><History className="size-4" aria-hidden="true" /></span>
          <h2 id="studio-history-title">{heading}</h2>
        </div>
        {jobs && jobs.length > 0 && <span className="studio-version">{jobs.length}</span>}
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
        {jobs?.slice(activePage * pageSize, (activePage + 1) * pageSize).map((job) => (
          <li key={job.id} className="py-3 first:pt-0">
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
          </li>
        ))}
      </ul>
      <HomePager label={heading} index={activePage} count={pageCount} onChange={setPageIndex} />
    </section>
  );
}
