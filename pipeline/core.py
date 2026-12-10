"""
pipeline/core.py — Reusable core entrypoint for Manga Translator pipeline.

Can be called directly from CLI (pipeline.py) or from FastAPI server (server.py).
"""

import time
import os
import gc
import sys
from pathlib import Path
from PIL import Image

try:
    import torch  # type: ignore[import-untyped]
    HAS_TORCH = True
except ImportError:
    HAS_TORCH = False

from pipeline.config import DEVICE, DEVICE_INFO, OUTPUT_DIR
from pipeline.detector import BubbleDetector, draw_debug_overlay
from pipeline.inpainter import InpaintProcessor
from pipeline.ocr import OCRProcessor, save_ocr_results
from pipeline.renderer import render_translations
from pipeline.translator import (
    TranslationResult,
    get_translator,
    run_translation,
    save_translation_results,
)


def run_pipeline(
    image_path: str = None,
    src_lang: str = "auto",
    tgt_lang: str = "id",
    output_dir: str = None,
    no_inpaint: bool = False,
    confidence: float = None,
    glossary: str = None,
    font_family: str = None,
    text_case: str = None,
    input_image_path: str = None,
    target_lang: str = None,
    prompt_mode: str = "v2_universal",
    custom_prompt: str = None,
    progress_callback = None,
    app_lang: str = "id",
    original_filename: str = None,
    cancel_event = None,
    translator_factory = get_translator,
) -> dict:
    """
    Executes the full 5-step translation pipeline and returns a structured dictionary of results.
    cancel_event: optional threading.Event — if set() at any checkpoint, raises InterruptedError
    """
    is_en = (app_lang or "id").lower() == "en"

    def check_cancel():
        """Raise InterruptedError if cancel has been requested — called between pipeline steps."""
        if cancel_event is not None and cancel_event.is_set():
            print("[Pipeline] Cancel checkpoint reached — aborting pipeline.")
            raise InterruptedError("Pipeline cancelled by user.")

    def notify(stage: int, status: str, msg: str):
        if progress_callback:
            try:
                progress_callback(stage, status, msg)
            except Exception:
                pass

    if not image_path and input_image_path:
        image_path = input_image_path
    if target_lang:
        tgt_lang = target_lang

    def normalize_lang(c: str) -> str:
        if not c: return "auto"
        s = str(c).strip().lower()
        if s in ("ja", "jp", "japanese", "japan"): return "jp"
        if s in ("ko", "kor", "korean", "korea"): return "ko"
        if s in ("zh", "cn", "chi", "chinese", "china"): return "zh"
        if s in ("en", "eng", "english"): return "en"
        if s in ("id", "ind", "indonesian", "indonesia"): return "id"
        if s in ("auto", "autodetect", "detect"): return "auto"
        return s

    src_lang = normalize_lang(src_lang)
    tgt_lang = normalize_lang(tgt_lang)
    import sys
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")

    input_path = Path(image_path)
    display_filename = original_filename or input_path.name

    if not input_path.exists():
        raise FileNotFoundError(f"File tidak ditemukan: {input_path}")

    out_base_dir = Path(output_dir) if output_dir else Path(OUTPUT_DIR)
    target_out_dir = out_base_dir / input_path.stem

    target_out_dir.mkdir(parents=True, exist_ok=True)

    print("=" * 60)
    print(f"  MiruTL Studio Pipeline Core")
    print("=" * 60)
    print(f"  Input:   {input_path} ({display_filename})")
    print(f"  Lang:    {src_lang} -> {tgt_lang}")
    print(f"  Device:  {DEVICE_INFO}")
    print(f"  Output:  {target_out_dir}/")
    print("=" * 60 + "\n")

    t_start = time.time()

    # Load image
    print("[Pipeline] Membuka gambar...")
    with Image.open(input_path) as img:
        image = img.convert("RGB")
    img_w, img_h = image.size
    print(f"[Pipeline] Ukuran: {img_w}x{img_h}px")

    out_original = target_out_dir / f"{input_path.stem}_original.jpg"
    image.save(out_original, quality=95)

    # Step 1: Bubble Detection
    notify(0, "in_progress", f"Detecting speech bubbles in {display_filename}..." if is_en else f"Mencari balon percakapan pada {display_filename}...")
    print("\n--- Step 1: Deteksi Speech Bubble ---")
    t1 = time.time()
    detector = BubbleDetector()
    kwargs = {}
    if confidence is not None:
        kwargs["confidence_threshold"] = confidence
        
    detections = detector.detect(image, **kwargs)
    print(f"[Detector] Ditemukan {len(detections)} speech bubble")

    out_detection = target_out_dir / f"{input_path.stem}_debug_detection.jpg"
    debug_detection = draw_debug_overlay(image, detections)
    debug_detection.save(out_detection, quality=95)

    dt1 = time.time() - t1
    print(f"[Pipeline] Debug deteksi saved: {out_detection}")
    print(f"[Step 1] Selesai dalam {dt1:.1f}s\n")
    notify(0, "completed", f"Found {len(detections)} speech bubbles ({dt1:.2f}s)" if is_en else f"Ditemukan {len(detections)} balon percakapan ({dt1:.2f}s)")

    # --- Cancel Checkpoint 1: After Detection ---
    check_cancel()

    if not detections:
        print("[Pipeline] WARNING: Tidak ada speech bubble terdeteksi.")
        out_result = target_out_dir / f"{input_path.stem}_result.jpg"
        image.save(out_result, quality=95)
        return {
            "outcome": "no_text",
            "output_result_image": str(out_result),
            "output_debug_detection": str(out_detection),
            "output_debug_inpainted": None,
            "bubbles": []
        }

    # Step 2: OCR
    notify(1, "in_progress", f"Reading comic text ({src_lang.upper()})..." if is_en else f"Membaca tulisan komik ({src_lang.upper()})...")
    print("--- Step 2: OCR ---")
    t2 = time.time()
    ocr_processor = OCRProcessor(lang=src_lang)
    ocr_results = ocr_processor.process(image, detections)

    out_ocr = target_out_dir / f"{input_path.stem}_ocr.json"
    save_ocr_results(ocr_results, out_ocr)
    dt2 = time.time() - t2
    detected_src = ocr_processor.lang.lower()
    print(f"[Step 2] Selesai dalam {dt2:.1f}s (Detected Lang: {detected_src.upper()})\n")
    
    # Pass detected language info in notify callback for frontend modal triggers
    if progress_callback:
        try:
            progress_callback(1, "completed_lang", detected_src)
        except Exception:
            pass

    notify(1, "completed", f"Text reading complete: {len(ocr_results)} bubbles ({dt2:.2f}s)" if is_en else f"Pembacaan teks selesai: {len(ocr_results)} balon ({dt2:.2f}s)")

    # --- Pause Checkpoint: If Same Language is Detected, Wait for User Confirmation ---
    is_same_lang = (detected_src == tgt_lang.lower())
    if is_same_lang and ocr_results and progress_callback:
        try:
            # Send pause notification to SSE stream so server blocks worker thread until user decides
            progress_callback(1, "same_lang_pause", detected_src)
        except Exception:
            pass

    # --- Cancel Checkpoint 2: After OCR ---
    check_cancel()

    if not ocr_results:
        print("[Pipeline] WARNING: Tidak ada teks terdeteksi dalam bubble.")
        out_result = target_out_dir / f"{input_path.stem}_result.jpg"
        image.save(out_result, quality=95)
        return {
            "outcome": "no_text",
            "output_result_image": str(out_result),
            "output_debug_detection": str(out_detection),
            "output_debug_inpainted": None,
            "bubbles": []
        }

    # Step 3: Translate
    detected_src = ocr_processor.lang.lower()
    is_same_lang = (detected_src == tgt_lang.lower())
    
    if is_same_lang:
        print(f"--- Step 3: Typesetting Mode (Source == Target: {tgt_lang.upper()}) — Bypassing LLM ---")
        notify(2, "in_progress", f"Same language detected ({tgt_lang.upper()}). Running Typesetting & Proofread Mode..." if is_en else f"Bahasa sama terdeteksi ({tgt_lang.upper()}). Memproses Mode Typesetting & Penataan...")
        translation_results = [
            TranslationResult(
                bubble_idx=ocr.bubble_idx,
                original=ocr.raw_text,
                translated=ocr.raw_text,
                target_lang=tgt_lang
            )
            for ocr in ocr_results
        ]
        dt3 = 0.1
    else:
        notify(2, "in_progress", f"Translating text to {tgt_lang.upper()}..." if is_en else f"Menerjemahkan teks ke {tgt_lang.upper()}...")
        print("--- Step 3: Translate ---")
        t3 = time.time()
        translator = translator_factory()

        def report_retry(attempt, total, delay, error):
            if delay:
                reason = error.localized(app_lang)
                message = (f"Attempt {attempt}/{total} starts in {delay:g}s. {reason}" if is_en else
                           f"Percobaan {attempt}/{total} dimulai dalam {delay:g} detik. {reason}")
            else:
                message = (f"Attempt {attempt}/{total} is translating the page." if is_en else
                           f"Percobaan {attempt}/{total} sedang menerjemahkan halaman.")
            notify(2, "in_progress", message)

        translation_results = run_translation(
            ocr_results,
            target_lang=tgt_lang,
            translator=translator,
            glossary_path=glossary,
            prompt_mode=prompt_mode,
            custom_prompt=custom_prompt,
            cancel_event=cancel_event,
            on_retry=report_retry,
        )
        dt3 = time.time() - t3

    out_translate = target_out_dir / f"{input_path.stem}_translated.json"
    save_translation_results(translation_results, out_translate)
    print(f"[Step 3] Selesai dalam {dt3:.1f}s\n")
    notify(2, "completed", f"Typesetting complete ({dt3:.2f}s)" if is_same_lang else (f"Language translation complete ({dt3:.2f}s)" if is_en else f"Penerjemahan bahasa selesai ({dt3:.2f}s)"))

    # --- Cancel Checkpoint 3: After Translation ---
    check_cancel()

    # Step 4: Inpainting
    out_inpainted = None
    if no_inpaint:
        print("--- Step 4: Inpainting SKIP (--no-inpaint) ---")
        inpainted = image
        notify(3, "completed", "Skipped cleaning original text" if is_en else "Pembersihan teks di-skip")
    else:
        notify(3, "in_progress", "Cleaning original comic text..." if is_en else "Membersihkan teks asli dari latar belakang komik...")
        print("--- Step 4: Inpainting ---")
        t4 = time.time()
        inpainter = InpaintProcessor()
        inpainted = inpainter.process(image, detections, translation_results)

        out_inpainted = target_out_dir / f"{input_path.stem}_debug_inpainted.jpg"
        inpainted.save(out_inpainted, quality=95)
        dt4 = time.time() - t4
        print(f"[Pipeline] Debug inpainted saved: {out_inpainted}")
        print(f"[Step 4] Selesai dalam {dt4:.1f}s\n")
        notify(3, "completed", f"Original text cleaning complete ({dt4:.2f}s)" if is_en else f"Pembersihan teks asli selesai ({dt4:.2f}s)")

        # --- Cancel Checkpoint 4: After Inpainting ---
        check_cancel()

    # Step 5: Render Text
    notify(4, "in_progress", "Typesetting & rendering new translation..." if is_en else "Menata & memasang teks terjemahan baru...")
    print("--- Step 5: Render Teks ---")
    t5 = time.time()
    result_image = render_translations(inpainted, detections, translation_results, original_image=image, font_family=font_family, text_case=text_case)

    out_result = target_out_dir / f"{input_path.stem}_result.jpg"
    result_image.save(out_result, quality=95)
    check_cancel()
    dt5 = time.time() - t5
    print(f"[Step 5] Selesai dalam {dt5:.1f}s\n")
    notify(4, "completed", f"Typesetting & rendering complete ({dt5:.2f}s)" if is_en else f"Penataan & pemasangan teks selesai ({dt5:.2f}s)")

    # Build bubble summary list
    det_by_idx = {d.idx: d for d in detections}
    bubble_summary = []
    for tr in translation_results:
        det = det_by_idx.get(tr.bubble_idx)
        font_sz = getattr(tr, "font_size_override", None) or getattr(tr, "fitted_font_size", None)
        bubble_summary.append({
            "id": tr.bubble_idx,
            "bbox": det.bbox if det else [0, 0, 0, 0],
            "label": det.label if det else "text_bubble",
            "text_ocr": tr.original,
            "text_translated": tr.translated,
            "font_size": font_sz,
            "font_family": getattr(tr, "font_family_override", None),
            "is_bold": bool(getattr(tr, "is_bold", False)),
            "is_italic": bool(getattr(tr, "is_italic", False)),
            "text_color": getattr(tr, "textColor", None),
            "stroke_color": getattr(tr, "strokeColor", None),
            "rotation": getattr(tr, "rotation", 0.0) or 0.0,
        })


    # Clear VRAM cache & collect garbage after each page to prevent memory leak
    try:
        gc.collect()
        if HAS_TORCH and torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass

    return {
        "outcome": "typeset" if is_same_lang else "translated",
        "output_result_image": str(out_result),
        "output_debug_detection": str(out_detection),
        "output_debug_inpainted": str(out_inpainted) if out_inpainted else None,
        "bubbles": bubble_summary
    }
