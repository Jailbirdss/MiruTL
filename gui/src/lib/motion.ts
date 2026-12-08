/**
 * lib/motion.ts — Satu-satunya sumber token motion & utilitas animasi terpusat.
 * Sesuai Bagian 13 spesifikasi.
 */

import type { Transition, Variants } from "framer-motion";
import { useReducedMotion } from "framer-motion";

export const duration = {
  instant: 0.09, // warna, bg, opacity hover
  fast: 0.14, // keluar; elemen kecil
  base: 0.19, // masuk; permukaan kecil (dropdown, tooltip, toast)
  moderate: 0.24, // permukaan besar (panel setelan, dialog, pindah layar)
  slow: 0.32, // crossfade seluruh permukaan (ganti tema) — BATAS MAKSIMUM
} as const;

export const ease = {
  out: [0.16, 1, 0.3, 1], // MASUK — decelerate tajam (rasa mahal)
  in: [0.4, 0, 1, 1], // KELUAR — cepat menghilang
  inOut: [0.4, 0, 0.2, 1], // BERPINDAH posisi/ukuran
} as const;

export const spring = {
  snappy: { type: "spring", stiffness: 420, damping: 34, mass: 0.8 },
  layout: { type: "spring", stiffness: 350, damping: 30, mass: 0.9 },
  emphasis: { type: "spring", stiffness: 500, damping: 26, mass: 0.7 },
} satisfies Record<string, Transition>;

export const enterTransition: Transition = { duration: duration.moderate, ease: ease.out };
export const exitTransition: Transition = { duration: duration.fast, ease: ease.in };

export const staggerConfig = { step: 0.028, max: 0.2 } as const;

export function useMotionSafe() {
  const reduce = useReducedMotion();
  return {
    reduce: !!reduce,
    surface(dy = 8, from = 0.97): Variants {
      return reduce
        ? {
            hidden: { opacity: 0 },
            show: { opacity: 1, transition: { duration: duration.fast } },
            gone: { opacity: 0, transition: { duration: duration.instant } },
          }
        : {
            hidden: { opacity: 0, y: dy, scale: from },
            show: { opacity: 1, y: 0, scale: 1, transition: enterTransition },
            gone: { opacity: 0, scale: 0.98, transition: exitTransition },
          };
    },
  };
}
