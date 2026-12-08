/**
 * stages.ts — Pemetaan nama tahap teknis backend ke label bahasa awam.
 */

export const STAGE_MAP: Record<string, { label: string; iconName: string }> = {
  detect: { label: "Mencari balon percakapan", iconName: "Search" },
  ocr: { label: "Membaca tulisan komik", iconName: "BookOpen" },
  translate: { label: "Menerjemahkan bahasa", iconName: "Languages" },
  inpaint: { label: "Membersihkan teks lama", iconName: "Eraser" },
  render: { label: "Menuliskan hasil terjemahan", iconName: "PenTool" },
};

export const STAGE_ORDER = ["detect", "ocr", "translate", "inpaint", "render"] as const;
export type PipelineStage = (typeof STAGE_ORDER)[number];
