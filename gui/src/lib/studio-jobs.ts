import type { BatchResultItem } from "@/components/result/result-screen";

export const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000";

export interface ComicArchive {
  id: string;
  name: string;
}

export type StudioFile = File & { archive?: ComicArchive };
export type PageOutcome = "translated" | "no_text" | "typeset";

interface PipelineResult {
  outcome: PageOutcome;
  original_image_url: string;
  result_image_url: string;
  bubbles: Array<{
    id: number;
    bbox: [number, number, number, number];
    text_ocr: string;
    text_translated: string;
    label: string;
    font_size?: number;
    font_family?: string;
    is_bold?: boolean;
    is_italic?: boolean;
    text_color?: string;
    stroke_color?: string;
    rotation?: number;
  }>;
}

export interface StudioPage {
  name: string;
  archive: ComicArchive | null;
  result: PipelineResult | null;
}

export interface StudioJob {
  id: string;
  source: string;
  target: string;
  font: string;
  pages: StudioPage[];
}

export interface JobSummary {
  id: string;
  createdAt: string;
  source: string;
  target: string;
  title: string;
  total: number;
  finished: number;
}

export type PipelineEvent =
  | {type: "detected_lang" | "same_lang_pause"; detected_lang: string}
  | {type: "progress"; stage: number; status: "in_progress" | "completed"; message: string}
  | {type: "result"; result: PipelineResult}
  | {type: "cancelled"; message: string}
  | {type: "error"; error: string; kind?: "apiKeyError" | "generic"; stage?: number};

export function toBatchResult(page: StudioPage, index: number): BatchResultItem[] {
  const result = page.result;
  if (!result) return [];

  return [{
    pageIndex: index,
    fileName: page.name,
    archive: page.archive ?? undefined,
    outcome: result.outcome,
    originalUrl: BACKEND_URL + result.original_image_url,
    resultUrl: BACKEND_URL + result.result_image_url,
    bubbles: result.bubbles.map((bubble) => ({
      id: bubble.id,
      bbox: bubble.bbox,
      text_ocr: bubble.text_ocr,
      text_translated: bubble.text_translated,
      label: bubble.label,
      fontSize: bubble.font_size ?? undefined,
      fontFamily: bubble.font_family ?? undefined,
      isBold: bubble.is_bold,
      isItalic: bubble.is_italic,
      textColor: bubble.text_color ?? undefined,
      strokeColor: bubble.stroke_color ?? undefined,
      rotation: bubble.rotation,
    })),
  }];
}

export function sourceUrl(jobId: string, index: number) {
  return `${BACKEND_URL}/api/jobs/${jobId}/pages/${index}/source`;
}

export async function studioRequest(path: string, options?: RequestInit) {
  const response = await fetch(BACKEND_URL + path, { cache: "no-store", ...options });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const detail = typeof data?.detail === "string" ? data.detail : `HTTP ${response.status}`;
    throw new Error(detail);
  }
  return response;
}

export async function createJob(files: StudioFile[], source: string, target: string, font: string): Promise<StudioJob> {
  const body = new FormData();
  body.append("options", JSON.stringify({
    source, target, font,
    archives: files.map((file) => file.archive ?? null),
  }));
  for (const file of files) body.append("files", file);
  return (await studioRequest("/api/jobs", { method: "POST", body })).json();
}

export async function loadJob(id: string): Promise<StudioJob> {
  return (await studioRequest(`/api/jobs/${id}`)).json();
}

export async function readTranslation(body: FormData, onEvent: (event: PipelineEvent) => void) {
  const controller = new AbortController();
  const decoder = new TextDecoder();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let buffer = "";
  const resetTimeout = () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => controller.abort(), 20000);
  };
  try {
    resetTimeout();
    const response = await studioRequest("/api/translate-stream", { method: "POST", body, signal: controller.signal });
    if (!response.body) throw new TypeError("Stream terjemahan tidak tersedia.");
    reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      resetTimeout();
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        if (!frame.startsWith("data: ")) continue;
        const event: PipelineEvent = JSON.parse(frame.slice(6));
        onEvent(event);
        if (event.type === "result" || event.type === "cancelled" || event.type === "error") {
          return event;
        }
      }
    }
    throw new TypeError("Stream terjemahan terputus.");
  } catch (error) {
    if (controller.signal.aborted) throw new TypeError("Backend berhenti mengirim progres.");
    throw error;
  } finally {
    clearTimeout(timeout);
    await reader?.cancel().catch(() => {});
    reader?.releaseLock();
  }
}
