"use client";

import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { UpdateProgressCard, type UpdateProgress } from "@/components/home/update-progress";
import type { Lang } from "@/lib/i18n";

interface HelperState {
  version: string;
  lang: Lang;
  theme: "light" | "dark";
  progress: UpdateProgress;
}

export default function UpdatingPage() {
  const [state, setState] = useState<HelperState | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await invoke<HelperState>("mirutl_update_helper_state");
        if (!active) return;
        document.documentElement.classList.toggle("dark", next.theme === "dark");
        document.documentElement.lang = next.lang;
        setState(next);
        if (next.progress.phase === "complete") {
          timer = setTimeout(() => void invoke("close_mirutl_update_helper"), 2500);
        } else if (next.progress.phase !== "failed") {
          timer = setTimeout(poll, 250);
        }
      } catch {
        if (active) timer = setTimeout(poll, 750);
      }
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--background)] p-5 sm:p-8" aria-busy={!state}>
      {state && (
        <div className="w-full max-w-[560px] motion-safe:animate-[mirutl-update-arrive_200ms_ease-out]">
          <UpdateProgressCard lang={state.lang} version={state.version} progress={state.progress}
            onClose={() => void invoke("close_mirutl_update_helper")} />
        </div>
      )}
    </main>
  );
}
