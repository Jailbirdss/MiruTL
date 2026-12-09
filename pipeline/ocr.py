"""
pipeline/ocr.py — Step 2: OCR teks dari area bubble.

Strategi per bahasa:
- Jepang (jp): manga-ocr — battle-tested, khusus manga, handle vertical text dengan benar
- Korea (ko): EasyOCR (lang=ko) — backend torch, nggak konflik sama torch pipeline lain.
  PaddleOCR awalnya direncanakan tapi konflik DLL pybind11 dengan torch di Windows
  (paddlepaddle-gpu register CUDA type yang sama → ImportError). EasyOCR install bersih.
- Cina (zh): EasyOCR (lang=ch_sim simplified / ch_tra traditional) — alasan sama dengan Korea.
- Auto: deteksi dari parameter --lang di CLI

Trade-off EasyOCR vs PaddleOCR untuk Korea/Cina:
- EasyOCR: backend torch (sama kayak manga-ocr & detector), install bersih, nggak konflik.
  Akurasi Korea teruji di sample sintetis (conf 0.79). Cina support simplified+traditional.
- PaddleOCR: multi-lang lebih lengkap, tapi konflik DLL sama torch di Windows — dead end.

Intermediate output: JSON array {bubble_idx, bbox, raw_text, lang, ocr_engine}
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

import numpy as np
from PIL import Image

from pipeline.config import DEVICE
from pipeline.detector import BubbleDetection


@dataclass
class OCRResult:
    """Hasil OCR untuk satu bubble."""
    bubble_idx: int
    bbox: tuple[int, int, int, int]
    raw_text: str
    lang: str           # bahasa sumber: "jp", "ko", "zh"
    ocr_engine: str     # engine yang dipakai: "manga-ocr", "paddleocr"
    confidence: float = 1.0  # confidence OCR (jika tersedia dari engine)


class MangaOCREngine:
    """
    OCR engine untuk manga Jepang.
    manga-ocr: fine-tuned TrOCR model, handle vertical text dengan baik.
    """

    def __init__(self, device: str = DEVICE):
        self.device = device
        self._ocr = None
        print(f"[OCR-JP] Engine: manga-ocr | Device: {device}")

    def _load(self):
        if self._ocr is not None:
            return
        from manga_ocr import MangaOcr  # type: ignore[import-untyped]
        # manga-ocr handle device via huggingface, force_cpu kalau bukan cuda
        pretrained_model_name_or_path = "kha-white/manga-ocr-base"
        self._ocr = MangaOcr(pretrained_model_name_or_path=pretrained_model_name_or_path,
                               force_cpu=(self.device == "cpu"))
        print(f"[OCR-JP] Model loaded")

    def read(self, image_crop: Image.Image) -> tuple[str, float]:
        """
        OCR satu crop bubble. Return (text, confidence).
        manga-ocr tidak expose confidence, return 1.0 sebagai placeholder.
        """
        self._load()
        if not isinstance(image_crop, Image.Image):
            image_crop = Image.fromarray(image_crop)
        image_crop = image_crop.convert("RGB")
        text = self._ocr(image_crop)  # type: ignore[operator]
        return text.strip(), 1.0


class EasyOCREngine:
    """
    OCR engine untuk Korea & Cina menggunakan EasyOCR.
    Backend torch (sama kayak manga-ocr & detector) — nggak konflik DLL.

    Lang mapping:
    - "ko" → manhwa Korea
    - "ch_sim" → manhua Cina simplified (mainland)
    - "ch_tra" → manhua Cina traditional (Taiwan/HK)
    """

    # Map kode bahasa project ke kode EasyOCR
    LANG_CODE_MAP = {
        "ko": ["ko"],
        "zh": ["ch_sim"],
        "en": ["en"],
        "id": ["en"],
    }

    def __init__(self, lang: str = "ko", use_gpu: Optional[bool] = None):
        # lang di sini kode project ("ko"/"zh") atau kode EasyOCR langsung ("ch_sim"/"ch_tra")
        self.lang = lang
        self.use_gpu = (DEVICE == "cuda") if use_gpu is None else use_gpu
        self._ocr: Optional[Any] = None
        print(f"[OCR-Easy] Lang: {lang} | GPU: {self.use_gpu}")

    def _load(self):
        if self._ocr is not None:
            return
        import easyocr  # type: ignore[import-untyped]
        # Resolve kode project ke list kode EasyOCR
        easy_langs = self.LANG_CODE_MAP.get(self.lang, [self.lang])
        print(f"[OCR-Easy] Loading model ({easy_langs}) — first run downloads ~50-100MB per lang...")
        self._ocr = easyocr.Reader(easy_langs, gpu=self.use_gpu)
        print(f"[OCR-Easy] Model loaded ({easy_langs})")

    def read(self, image_crop: Image.Image) -> tuple[str, float]:
        """
        OCR satu crop bubble. Return (text, avg_confidence).
        EasyOCR return list of (bbox_points, text, confidence) per line.
        """
        self._load()
        assert self._ocr is not None
        img_array = np.array(image_crop.convert("RGB"))
        result = self._ocr.readtext(img_array)  # type: ignore[union-attr]

        if not result:
            return "", 0.0

        lines = []
        confidences = []

        for item in result:
            # EasyOCR format: (bbox_points, text, confidence)
            if len(item) < 3:
                continue
            text, conf = item[1], item[2]
            if text:
                lines.append(text)
                confidences.append(float(conf))

        combined_text = " ".join(lines)
        avg_conf = sum(confidences) / len(confidences) if confidences else 0.0
        return combined_text.strip(), avg_conf


def detect_script(text: str) -> str | None:
    """
    Deteksi bahasa dari string teks berdasarkan Unicode range:
    - Hiragana/Katakana -> 'jp'
    - Hangul -> 'ko'
    - Hanzi (CJK Ideographs) tanpa Kana/Hangul -> 'zh'
    """
    if not text or not text.strip():
        return None

    has_kana = bool(re.search(r"[\u3040-\u309F\u30A0-\u30FF]", text))
    has_hangul = bool(re.search(r"[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]", text))
    has_hanzi = bool(re.search(r"[\u4E00-\u9FFF]", text))

    if has_kana:
        return "jp"
    if has_hangul:
        return "ko"
    if has_hanzi and not has_kana and not has_hangul:
        return "zh"

    return None


def preprocess_crop_for_ocr(crop: Image.Image, engine: str = "easyocr") -> Image.Image:
    """
    Preprocess image crop sebelum diserahkan ke OCR engine:
    - Auto-padding 8px untuk mencegah teks terpotong di pinggir
    - Enhancing contrast & sharpness khusus untuk EasyOCR (font Korea/Cina)
    """
    from PIL import ImageEnhance

    if not isinstance(crop, Image.Image):
        crop = Image.fromarray(crop)

    crop = crop.convert("RGB")

    # Untuk EasyOCR (Korea/Cina), tingkatkan kontras & ketajaman font
    if engine in ("easyocr", "ko", "zh"):
        enhancer_contrast = ImageEnhance.Contrast(crop)
        crop = enhancer_contrast.enhance(1.25)

        enhancer_sharpness = ImageEnhance.Sharpness(crop)
        crop = enhancer_sharpness.enhance(1.4)

    return crop


class PaddleSubprocessEngine:
    """
    OCR engine untuk Korea & Cina menggunakan PaddleOCR via Isolated Subprocess.
    Mencegah 100% bentrok C++ DLL / CUDA memory collision dengan PyTorch di Windows.

    Lang mapping:
    - "ko" -> "korean"
    - "zh" -> "ch"
    """
    LANG_MAP = {
        "ko": "korean",
        "zh": "ch",
        "en": "en",
        "jp": "japan",
    }

    def __init__(self, lang: str = "ko"):
        self.lang = lang
        self.paddle_lang = self.LANG_MAP.get(lang, "korean")
        print(f"[OCR-Paddle] Lang: {lang} ({self.paddle_lang}) via Subprocess")

    def read(self, image_crop: Image.Image) -> tuple[str, float]:
        res = self.read_batch([image_crop])
        return res[0] if res else ("", 0.0)

    def read_batch(self, crop_images: list[Image.Image]) -> list[tuple[str, float]]:
        import subprocess
        import sys
        import tempfile
        import shutil

        if not crop_images:
            return []

        temp_dir = Path(tempfile.mkdtemp(prefix="paddle_crops_"))
        crop_paths = []

        try:
            for idx, img in enumerate(crop_images):
                p = temp_dir / f"crop_{idx}.jpg"
                img.save(p, quality=95)
                crop_paths.append(str(p))

            worker_script = Path(__file__).parent / "paddle_worker.py"
            cmd = [
                sys.executable,
                str(worker_script),
                "--crops", *crop_paths,
                "--lang", self.paddle_lang,
            ]

            res = subprocess.run(cmd, capture_output=True, text=True, timeout=120, encoding="utf-8")
            raw_out = res.stdout.strip() if res.stdout else ""

            # Cari baris JSON di stdout (abaikan warning log)
            json_line = None
            for line in raw_out.splitlines():
                line_str = line.strip()
                if line_str.startswith("[") and line_str.endswith("]"):
                    json_line = line_str
                    break

            if not json_line:
                print(f"[OCR-Paddle] Output stdout: {raw_out[:100]}")
                return [("", 0.0)] * len(crop_images)

            data = json.loads(json_line)
            out_results = []
            for item in data:
                out_results.append((item.get("text", ""), float(item.get("confidence", 0.0))))
            return out_results

        except Exception as e:
            print(f"[OCR-Paddle] Exception: {e}")
            return [("", 0.0)] * len(crop_images)
        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)


class OCRProcessor:
    """
    Processor utama yang mengkoordinasikan OCR per-bubble.
    Punya kecerdasan multi-language routing & auto-detect.
    """

    def __init__(self, lang: str = "auto"):
        """
        Args:
            lang: "jp" | "ko" | "zh" | "auto"
        """
        self.lang = lang
        self._engines: dict[str, Any] = {}
        if lang != "auto":
            self._init_engine(lang)

    def _init_engine(self, lang: str):
        """Inisialisasi engine yang dibutuhkan (lazy — model baru di-load saat pertama pakai)."""
        if lang in ("ja", "jp", "japanese"):
            lang = "jp"
        elif lang in ("ko", "kr", "kor", "korean"):
            lang = "ko"
        elif lang in ("zh", "cn", "chi", "chinese"):
            lang = "zh"
        elif lang in ("en", "eng", "english"):
            lang = "en"
        elif lang in ("id", "ind", "indonesian"):
            lang = "id"

        if lang not in self._engines:
            if lang == "jp":
                self._engines["jp"] = MangaOCREngine()
            elif lang in ("ko", "zh"):
                try:
                    self._engines[lang] = PaddleSubprocessEngine(lang=lang)
                except Exception as e:
                    print(f"[OCR] Fallback ke EasyOCR untuk lang '{lang}': {e}")
                    self._engines[lang] = EasyOCREngine(lang=lang)
            elif lang in ("en", "id"):
                self._engines[lang] = EasyOCREngine(lang="en")
            else:
                raise ValueError(f"Language code '{lang}' is not supported. Choose from: jp (Japanese), ko (Korean), zh (Chinese), en (English), id (Indonesian), or auto.")

    def detect_auto_language(self, image: Image.Image, detections: list[BubbleDetection]) -> str:
        """
        Deteksi bahasa otomatis dengan strategi 2-Tier + Batching:

        Tier 1 (KILAT < 2s): Probe JP via MangaOCR dengan threshold SANGAT KETAT.
          - Threshold: >= 5 Hiragana, ratio >= 0.35, >= 2/3 bubble confirm.
          - Manga JP pasti lolos → return "jp" langsung (skip semua PaddleOCR!).
          - Manhwa KO tidak lolos karena MangaOCR menghasilkan Hiragana acak dari Hangul
            yang TIDAK bisa konsisten memenuhi threshold ketat ini (>= 5 char, >= 0.35 ratio,
            di >= 2 dari 3 bubble berbeda).

        Tier 2 (hanya jika JP tidak terdeteksi): PaddleOCR BATCHED.
          - Semua crop dikirim sekaligus via read_batch() → 1 subprocess saja per bahasa!
          - Bukan N subprocess per bubble seperti sebelumnya (bug performa tersembunyi).
          - KO: ~12-15 detik (bukan ~25-30 detik)
          - ZH: ~12-15 detik jika KO tidak ketemu

        Fallback: JP (jika ada >= 1 Hiragana di Tier 1 namun tidak cukup ketat)
        """
        if not detections:
            return "jp"

        print("[OCR-Auto] Memulai deteksi bahasa otomatis...")
        # Ambil 3 bubble terbesar (lebih sedikit = lebih cepat, cukup representatif)
        sample_dets = sorted(detections, key=lambda d: d.area, reverse=True)[:3]
        crops = [self._crop_bubble(image, det.bbox) for det in sample_dets]

        # --- Tier 1: KILAT (< 2s) — Probe Hiragana (JP) via MangaOCR ---
        # Threshold KETAT untuk memastikan Manhwa KO tidak lolos:
        #   >= 5 Hiragana murni DAN ratio >= 0.35 per bubble, minimal 2 dari 3 bubble
        jp_hiragana_count = 0
        try:
            self._init_engine("jp")
            jp_engine = self._engines["jp"]
            for det, crop in zip(sample_dets, crops):
                text, _ = jp_engine.read(crop)
                total_chars = len(text.replace(" ", ""))
                if total_chars == 0:
                    continue
                hiragana_chars = len(re.findall(r"[\u3041-\u3096]", text))
                hiragana_ratio = hiragana_chars / total_chars
                if hiragana_chars >= 5 and hiragana_ratio >= 0.35:
                    jp_hiragana_count += 1
                    print(f"[OCR-Auto-Fast] JP Hiragana Bubble #{det.idx}: {text[:30]!r} (hiragana={hiragana_chars}, ratio={hiragana_ratio:.2f})")

            # >= 2 dari 3 bubble konfirmasi → 100% Manga Jepang!
            if jp_hiragana_count >= 2:
                print(f"[OCR-Auto] ✓ Terdeteksi Bahasa Jepang (JP Kilat) — {jp_hiragana_count}/3 bubble Hiragana murni")
                return "jp"
        except Exception as e:
            print(f"[OCR-Auto] Fast JP probe error: {e}")

        # --- Tier 2: PaddleOCR BATCHED — KO (Korea) ---
        # KRITIS: Gunakan read_batch(crops) → 1 subprocess untuk semua crop sekaligus!
        # (bukan read() per crop yang spawn N subprocess berbeda)
        ko_hangul_count = 0
        try:
            self._init_engine("ko")
            ko_engine = self._engines["ko"]
            batch_results = ko_engine.read_batch(crops)  # 1 subprocess saja!
            for i, (text, _) in enumerate(batch_results):
                hangul_chars = len(re.findall(r"[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]", text))
                total_chars = len(text.replace(" ", ""))
                hangul_ratio = hangul_chars / total_chars if total_chars > 0 else 0.0
                if hangul_chars >= 4 and hangul_ratio >= 0.60:
                    ko_hangul_count += 1
                    print(f"[OCR-Auto] KO Hangul Bubble #{i}: {text[:30]!r} (hangul={hangul_chars}, ratio={hangul_ratio:.2f})")
            if ko_hangul_count >= 2:
                print(f"[OCR-Auto] ✓ Terdeteksi Bahasa Korea (KO) — {ko_hangul_count} bubble Hangul")
                return "ko"
        except Exception as e:
            print(f"[OCR-Auto] Probe KO error: {e}")

        # --- Tier 2: PaddleOCR BATCHED — ZH (Cina/Mandarin) ---
        zh_hanzi_count = 0
        try:
            self._init_engine("zh")
            zh_engine = self._engines["zh"]
            batch_results = zh_engine.read_batch(crops)  # 1 subprocess saja!
            for i, (text, _) in enumerate(batch_results):
                hanzi_chars = len(re.findall(r"[\u4E00-\u9FFF\u3400-\u4DBF]", text))
                kana_hangul = len(re.findall(r"[\u3040-\u30FF\uAC00-\uD7A3]", text))
                total_chars = len(text.replace(" ", ""))
                hanzi_ratio = hanzi_chars / total_chars if total_chars > 0 else 0.0
                if hanzi_chars >= 4 and hanzi_ratio >= 0.60 and kana_hangul == 0:
                    zh_hanzi_count += 1
                    print(f"[OCR-Auto] ZH Hanzi Bubble #{i}: {text[:30]!r} (ratio={hanzi_ratio:.2f})")
            if zh_hanzi_count >= 2:
                print(f"[OCR-Auto] ✓ Terdeteksi Bahasa Cina (ZH) — {zh_hanzi_count} bubble Hanzi")
                return "zh"
        except Exception as e:
            print(f"[OCR-Auto] Probe ZH error: {e}")

        # --- Tier 2: EasyOCR — EN/Latin ---
        try:
            if "en_probe" not in self._engines:
                import easyocr  # type: ignore[import-untyped]
                self._engines["en_probe"] = easyocr.Reader(["en"], gpu=(DEVICE == "cuda"))
            en_reader = self._engines["en_probe"]
            en_latin_count = 0
            for crop in crops:
                img_array = np.array(crop.convert("RGB"))
                result = en_reader.readtext(img_array)
                full_text = " ".join(item[1] for item in result if len(item) >= 2)
                latin_chars = len(re.findall(r"[a-zA-Z]", full_text))
                cjk_chars = len(re.findall(r"[\u4E00-\u9FFF\u3040-\u30FA\uAC00-\uD7A3]", full_text))
                if latin_chars >= 6 and cjk_chars == 0:
                    en_latin_count += 1
                    print(f"[OCR-Auto] EN/ID Latin: {latin_chars} huruf Latin")
            if en_latin_count >= 2:
                print(f"[OCR-Auto] ✓ Terdeteksi Bahasa Latin (EN/ID) — {en_latin_count} bubble")
                return "en"
        except Exception as e:
            print(f"[OCR-Auto] Probe EN error: {e}")

        # Fallback: jika Tier 1 ada minimal 1 Hiragana, masih JP
        if jp_hiragana_count >= 1:
            print(f"[OCR-Auto] Fallback JP — {jp_hiragana_count} bubble Hiragana terkonfirmasi")
            return "jp"

        print("[OCR-Auto] Bahasa tidak terdeteksi pasti — fallback ke Jepang (jp)")
        return "jp"

    def _crop_bubble(self, image: Image.Image, bbox: tuple[int, int, int, int]) -> Image.Image:
        """Crop area bubble dari gambar dengan sedikit padding (+8px)."""
        x1, y1, x2, y2 = bbox
        img_w, img_h = image.size
        pad = 8
        x1 = max(0, x1 - pad)
        y1 = max(0, y1 - pad)
        x2 = min(img_w, x2 + pad)
        crop = image.crop((x1, y1, x2, y2))
        return preprocess_crop_for_ocr(crop, self.lang)

    def process(self, image: Image.Image, detections: list[BubbleDetection], on_detected_callback=None) -> list[OCRResult]:
        """
        Jalankan OCR untuk semua bubble yang terdeteksi.

        Args:
            image: gambar original (PIL Image)
            detections: list BubbleDetection dari step deteksi
            on_detected_callback: callback function dipanggil saat bahasa terdeteksi

        Returns:
            List OCRResult (bisa lebih pendek dari detections jika ada bubble kosong)
        """
        if self.lang == "auto":
            detected_lang = self.detect_auto_language(image, detections)
            self.lang = detected_lang
            self._init_engine(detected_lang)
            print(f"[OCR] Mode auto berhasil mendeteksi bahasa: {self.lang.upper()}")
            if on_detected_callback:
                try:
                    on_detected_callback(detected_lang)
                except Exception:
                    pass

        results: list[OCRResult] = []
        lang = self.lang

        engine = self._engines.get(lang)
        if engine is None:
            raise RuntimeError(f"Mesin OCR tidak tersedia untuk {lang}.")
        actual_engine = engine
        engine_name = {
            "jp": "manga-ocr",
            "ko": "paddleocr-ko",
            "zh": "paddleocr-zh",
            "en": "easyocr-en",
            "id": "easyocr-en",
        }.get(lang, "unknown")
        # Jika engine aktual adalah EasyOCR (fallback dari Paddle), update label
        if hasattr(actual_engine, 'LANG_CODE_MAP'):
            engine_name = {
                "ko": "easyocr-ko",
                "zh": "easyocr-ch_sim",
            }.get(lang, engine_name)

        readable = 0
        for det in detections:
            crop = self._crop_bubble(image, det.bbox)
            try:
                text, conf = engine.read(crop)
            except Exception as e:
                print(f"[OCR] Error pada bubble #{det.idx}: {e}")
                continue
            readable += 1

            if not text.strip():
                print(f"[OCR] Bubble #{det.idx}: kosong (skip)")
                continue

            print(f"[OCR] Bubble #{det.idx}: \"{text[:50]}{'...' if len(text) > 50 else ''}\" (conf: {conf:.2f})")

            results.append(OCRResult(
                bubble_idx=det.idx,
                bbox=det.bbox,
                raw_text=text,
                lang=lang,
                ocr_engine=engine_name,
                confidence=conf,
            ))

        if detections and not readable:
            raise RuntimeError(f"OCR {lang} gagal membaca semua area teks.")
        print(f"[OCR] Selesai: {len(results)}/{len(detections)} bubble punya teks")
        return results


def save_ocr_results(results: list[OCRResult], output_path: str | Path):
    """Simpan hasil OCR ke JSON file sebagai intermediate debug output."""
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    data = [
        {
            "bubble_idx": r.bubble_idx,
            "bbox": list(r.bbox),
            "raw_text": r.raw_text,
            "lang": r.lang,
            "ocr_engine": r.ocr_engine,
            "confidence": round(r.confidence, 4),
        }
        for r in results
    ]

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"[OCR] Saved: {output_path}")
