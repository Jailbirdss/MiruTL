"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const steps = [
  {
    id: "Daftar atau masuk", en: "Sign up or sign in",
    idBody: "Klik Get API key, lalu masuk atau buat akun.",
    enBody: "Click Get API key, then sign in or create an account.",
    image: "openrouter-home", width: 1917, height: 968,
    boxes: [[172, 498, 195, 77]],
    url: "https://openrouter.ai/",
  },
  {
    id: "Buka menu Keys", en: "Open the Keys menu",
    idBody: "Buka Dashboard, pilih workspace, lalu klik Keys di sidebar.",
    enBody: "Open Dashboard, choose your workspace, then click Keys in the sidebar.",
    image: "workspace-keys", width: 1913, height: 896,
    boxes: [[17, 264, 115, 53]],
    url: "https://openrouter.ai/settings/keys",
  },
  {
    id: "Mulai membuat key", en: "Start creating a key",
    idBody: "Di halaman Keys, klik New key.",
    enBody: "On the Keys page, click New key.",
    image: "new-key", width: 1917, height: 897,
    boxes: [[1723, 82, 148, 59]],
  },
  {
    id: "Beri nama key", en: "Name your key",
    idBody: "Isi Name dengan MiruTL.",
    enBody: "In Name, enter MiruTL.",
    image: "key-form", width: 1441, height: 901,
    boxes: [[425, 106, 598, 107]],
  },
  {
    id: "Atur masa berlaku dan batas kredit", en: "Set expiration and credit limit",
    idBody: "Pilih Expiration dan Credit limit sesuai kebutuhan, lalu klik Create.",
    enBody: "Choose an expiration and credit limit, then click Create.",
    image: "key-options", width: 715, height: 897,
    boxes: [[46, 319, 579, 94], [66, 544, 535, 106], [527, 816, 96, 66]],
  },
  {
    id: "Salin API key", en: "Copy your API key",
    idBody: "Klik tombol Copy. Simpan key dengan aman karena OpenRouter hanya menampilkan key lengkap sekali.",
    enBody: "Click Copy. Store the key securely because OpenRouter shows the full secret only once.",
    image: "copy-key", width: 1573, height: 725,
    boxes: [[880, 194, 64, 66]],
  },
  {
    id: "Tempel key di MiruTL", en: "Paste the key into MiruTL",
    idBody: "Di tab API Key, pilih OpenRouter dan tempel key ke kolom Access key.",
    enBody: "In the API Key tab, select OpenRouter and paste the key into Access key.",
    image: "mirutl-key", width: 845, height: 1022,
    boxes: [[48, 216, 773, 97], [48, 319, 773, 94]],
  },
  {
    id: "Cari model gratis", en: "Find a free model",
    idBody: "Klik Search di OpenRouter dan ketik free.",
    enBody: "Click Search on OpenRouter and type free.",
    image: "search", width: 335, height: 85,
    boxes: [[43, 6, 255, 54]],
    url: "https://openrouter.ai/collections/free-models",
  },
  {
    id: "Pilih model", en: "Choose a model",
    idBody: "Pilih Free Models Router untuk memakai openrouter/free, atau buka model chat yang berakhiran :free.",
    enBody: "Choose Free Models Router to use openrouter/free, or open a chat model ending in :free.",
    image: "free-models", width: 841, height: 641,
    boxes: [[20, 19, 179, 56], [22, 562, 258, 55]],
  },
  {
    id: "Salin Model ID", en: "Copy the model ID",
    idBody: "Salin Model ID lengkap, termasuk nama provider dan akhiran :free jika ada. Model di gambar hanya contoh.",
    enBody: "Copy the full model ID, including the provider and the :free suffix when shown. The pictured model is an example.",
    image: "copy-model", width: 711, height: 262,
    boxes: [[30, 77, 317, 52]],
  },
  {
    id: "Uji dan simpan", en: "Test and save",
    idBody: "Tempel Model ID, klik Uji Koneksi, lalu Simpan Perubahan. HTTP 429 biasanya berarti batas pemakaian tercapai.",
    enBody: "Paste the model ID, test the connection, and save your settings. HTTP 429 usually means you reached a usage limit.",
    image: "mirutl-save", width: 835, height: 930,
    boxes: [[40, 365, 772, 103], [42, 661, 156, 69], [601, 858, 212, 67]],
  },
];

interface ApiKeyGuideProps {
  open: boolean;
  onClose: () => void;
  onSettings: () => void;
}

export function ApiKeyGuide({ open, onClose, onSettings }: ApiKeyGuideProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const openSettingsAfterExit = useRef(false);
  const [index, setIndex] = useState(0);
  const { lang } = useI18n();
  const english = lang === "en";
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : 0.28;
  const ease = [0.22, 1, 0.36, 1] as const;
  const step = steps[index];
  const last = index === steps.length - 1;

  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) {
      element.showModal();
    }
  }, [open]);

  function finish(openSettings = false) {
    openSettingsAfterExit.current = openSettings;
    onClose();
  }

  return (
    <dialog ref={dialog} aria-labelledby="api-guide-title" data-visible={open}
      onCancel={(event) => { event.preventDefault(); if (open) finish(); }}
      className="api-guide-dialog m-auto max-h-[92dvh] w-[min(56rem,calc(100%-2rem))] overflow-y-auto rounded-2xl bg-transparent text-[var(--fg)]">
      <AnimatePresence onExitComplete={() => {
        dialog.current?.close();
        setIndex(0);
        if (openSettingsAfterExit.current) {
          openSettingsAfterExit.current = false;
          onSettings();
        }
      }}>
      {open && (
        <motion.div
          initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.96, y: reducedMotion ? 0 : 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.98 }}
          transition={{ duration, ease }}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl sm:p-7"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="api-guide-title" className="text-xl font-bold">{english ? "How to get an API key" : "Cara mendapatkan API key"}</h2>
            <motion.button whileTap={{ scale: reducedMotion ? 1 : 0.93 }} autoFocus type="button" onClick={() => finish()} aria-label={english ? "Close guide" : "Tutup panduan"} className="rounded-lg p-2 hover:bg-[var(--surface-muted)]">
              <X size={18} />
            </motion.button>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--surface-muted)]" aria-hidden="true">
            <motion.div className="h-full origin-left bg-[var(--accent-600)]" animate={{ scaleX: (index + 1) / steps.length }} transition={{ duration }} />
          </div>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.section key={index} initial={{ opacity: 0, x: reducedMotion ? 0 : 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reducedMotion ? 0 : -6 }} transition={{ duration, ease }} className="mt-4 w-full">
              <p className="text-xs font-semibold text-[var(--fg-subtle)]">{index + 1} / {steps.length}</p>
              <h3 className="mt-1 text-lg font-bold" aria-live="polite">{english ? step.en : step.id}</h3>
              <p className="mt-1 text-sm leading-relaxed">{english ? step.enBody : step.idBody}</p>
              <figure className="mx-auto mt-4 overflow-hidden rounded-lg" style={{ width: `min(100%, ${42 * step.width / step.height}dvh)` }}>
                <div className="relative">
                  <Image src={`/tutorial/${step.image}.png`} alt={english ? step.en : step.id} width={step.width} height={step.height} unoptimized loading="eager" className="block h-auto w-full" />
                  {step.boxes.map(([left, top, width, height]) => (
                    <motion.span key={`${left}-${top}`} aria-hidden="true" className="pointer-events-none absolute rounded-sm border-2 border-red-500 ring-1 ring-red-950/40"
                      style={{ left: `${left / step.width * 100}%`, top: `${top / step.height * 100}%`, width: `${width / step.width * 100}%`, height: `${height / step.height * 100}%` }}
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration }} />
                  ))}
                </div>
              </figure>
              {step.url && (
                <a href={step.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold underline">
                  OpenRouter
                </a>
              )}
            </motion.section>
          </AnimatePresence>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4 text-sm">
            <button type="button" onClick={() => finish()} className="rounded-lg px-3 py-2 hover:bg-[var(--surface-muted)]">{english ? "Skip" : "Lewati"}</button>
            <div className="flex gap-2">
              <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)} className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-2 disabled:opacity-40">{english ? "Back" : "Kembali"}</button>
              <motion.button whileTap={{ scale: reducedMotion ? 1 : 0.95 }} type="button" onClick={() => last ? finish(true) : setIndex(index + 1)} className="flex items-center gap-1 rounded-lg bg-[var(--accent-600)] px-3 py-2 font-semibold text-white">
                {last ? (english ? "Open API settings" : "Buka pengaturan API") : (english ? "Next" : "Berikutnya")}
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </dialog>
  );
}
