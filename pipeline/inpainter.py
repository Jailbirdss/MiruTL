"""
pipeline/inpainter.py — Step 4: Hapus teks asli dari gambar (inpainting).

Strategi:
1. Generate mask dari bounding box bubble yang punya teks
2. Apply inpainting untuk fill area teks dengan background
3. Return gambar bersih siap untuk render teks baru

Model inpainting:
- Default: LaMa via simple-lama-inpainting
  LaMa lebih rapi untuk background bertekstur (screentone manga, pola webtoon)
  dibanding cv2.inpaint yang dilatih untuk foto natural.
- Fallback: cv2.inpaint (Telea method) kalau LaMa gagal/error

Trade-off GPU vs CPU untuk LaMa:
- GPU: inference cepat (<1s per gambar)
- CPU: tetap jalan tapi lambat (5-30s per gambar tergantung resolusi)
  simple-lama-inpainting support CPU, jadi tidak ada code path berbeda
"""

from __future__ import annotations

from typing import Any, Optional

import re
import cv2
import numpy as np
from PIL import Image, ImageDraw

from pipeline.config import DEVICE, INPAINT_FALLBACK_TO_CV2, MASK_PADDING
from pipeline.detector import BubbleDetection
from pipeline.translator import TranslationResult


class LaMaInpainter:
    """
    Inpainter menggunakan LaMa (Large Mask inpainting) via simple-lama-inpainting.
    Model di-load sekali, bisa dipakai berkali-kali.
    """

    def __init__(self, device: str = DEVICE):
        self.device = device
        # Optional karena lazy-load: None sampai _load() dipanggil.
        # Any karena SimpleLama nggak expose type stub — __call__ duck-typed runtime.
        self._lama: Optional[Any] = None
        print(f"[Inpaint] Engine: LaMa | Device: {device}")

    def _load(self):
        if self._lama is not None:
            return
        from simple_lama_inpainting import SimpleLama  # type: ignore[import-untyped]
        # SimpleLama auto-detect GPU/CPU berdasarkan availability
        # Bisa di-override lewat env var SIMPLE_LAMA_DEVICE atau argumen constructor
        print("[Inpaint] Loading LaMa model (pertama kali butuh download ~200MB)...")
        self._lama = SimpleLama()
        print("[Inpaint] LaMa loaded")

    def inpaint(
        self,
        image: Image.Image,
        mask: Image.Image,
    ) -> Image.Image:
        """
        Inpaint image menggunakan mask.
        
        Args:
            image: PIL Image RGB — gambar asli
            mask: PIL Image mode L (grayscale) — putih = area yang di-inpaint
            
        Returns:
            PIL Image RGB — gambar dengan area mask sudah di-fill background
        """
        self._load()
        assert self._lama is not None  # _load() menjamin terisi; narrow None -> tipe konkret
        result = self._lama(image, mask)  # type: ignore[operator]
        if result.size == image.size:
            return result

        # LaMa pads the right and bottom edges to a multiple of 8.
        width, height = image.size
        return result.crop((0, 0, width, height))


class CV2Inpainter:
    """
    Fallback inpainter menggunakan cv2.inpaint (Telea method).
    Kualitas jauh di bawah LaMa untuk background bertekstur,
    tapi tidak butuh model download dan jalan murni CPU.
    Dipakai hanya kalau LaMa gagal.
    """

    def inpaint(self, image: Image.Image, mask: Image.Image) -> Image.Image:
        img_array = np.array(image.convert("RGB"))
        mask_array = np.array(mask.convert("L"))

        # cv2.inpaint butuh mask uint8 dengan nilai 255 = area yang di-inpaint
        _, binary_mask = cv2.threshold(mask_array, 127, 255, cv2.THRESH_BINARY)

        result = cv2.inpaint(img_array, binary_mask, inpaintRadius=3, flags=cv2.INPAINT_TELEA)
        return Image.fromarray(result)


def build_mask_and_clean_image(
    image: Image.Image,
    detections: list[BubbleDetection],
    translation_results: list[TranslationResult],
) -> tuple[Image.Image, Image.Image]:
    """
    Inpainting Presisi 100% Bebas Box (Pure Stroke Mask + LaMa Neural Reconstruction):
    - Mengisolasi HANYA stroke huruf (teks jepang + halo font) menggunakan RGB color distance presisi.
    - Mengirim mask stroke tipis ke LaMa Neural Inpainter untuk merekonstruksi gradient warna gelembung,
      garis radiasi, dan tekstur background secara seamless tanpa membuat tambalan kotak/box sama sekali.

    Returns:
        (filled_image, lama_mask)
    """
    translated_idx = {r.bubble_idx for r in translation_results}
    det_by_idx = {d.idx: d for d in detections}

    img_np = np.array(image.convert("RGB")).copy()
    gray = cv2.cvtColor(img_np, cv2.COLOR_RGB2GRAY)
    h, w = gray.shape

    lama_mask = np.zeros((h, w), dtype=np.uint8)

    trans_by_idx = {r.bubble_idx: r.translated for r in translation_results}

    for idx in translated_idx:
        if idx not in det_by_idx:
            continue
        det = det_by_idx[idx]

        # Gelembung yang hanya berisi titik/tanda baca (misal '...', '……') dipertahankan gambar aslinya
        translated_text = trans_by_idx.get(idx, "")
        cleaned_punct = re.sub(r'[\s\.\…\ー\-\!\?\,\;\:\~]', '', translated_text)
        if not cleaned_punct:
            print(f"[Inpaint] Bubble #{idx} berisi titik/tanda baca murni ({translated_text!r}) — pertahankan gambar asli")
            continue

        x1, y1, x2, y2 = det.bbox
        bw = x2 - x1
        bh = y2 - y1

        cx1, cy1 = max(0, x1), max(0, y1)
        cx2, cy2 = min(w, x2), min(h, y2)

        if cx2 <= cx1 or cy2 <= cy1:
            continue

        crop_rgb = img_np[cy1:cy2, cx1:cx2]
        crop_gray = gray[cy1:cy2, cx1:cx2]
        if crop_gray.size == 0:
            continue

        # Ambil border pixels untuk estimasi warna murni background bubble
        top = crop_rgb[0, :, :]
        bottom = crop_rgb[-1, :, :]
        left = crop_rgb[:, 0, :]
        right = crop_rgb[:, -1, :]
        border = np.vstack([top, bottom, left, right])

        border_lum = cv2.cvtColor(border.reshape(1, -1, 3), cv2.COLOR_RGB2GRAY).flatten()
        valid_border = border[border_lum > 30]
        if len(valid_border) == 0:
            valid_border = border

        bg_color = np.median(valid_border, axis=0).astype(np.float32)

        # 1. Distance warna RGB (threshold 12.0) untuk mengisolasi piksel font + halo/anti-aliasing
        diff = np.linalg.norm(crop_rgb.astype(np.float32) - bg_color, axis=2)
        text_pixels = (diff > 12.0).astype(np.uint8) * 255

        # 2. Kombinasikan dengan Otsu thresholding pada grayscale crop untuk menangkap piksel teks gelap
        _, otsu = cv2.threshold(crop_gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
        combined = cv2.bitwise_or(text_pixels, otsu)

        # 3. Filter noise bintik kecil (< 6px area)
        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(combined)
        text_clean = np.zeros_like(combined)
        for i in range(1, num_labels):
            if stats[i, cv2.CC_STAT_AREA] >= 6:
                text_clean[labels == i] = 255

        # 4. Dilatasi stroke (kernel 7x7) agar mencakup seluruh outline & halo font secara 100% spotless
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
        dilated = cv2.dilate(text_clean, kernel, iterations=2)

        # Hapus piksel teks asli pada img_np dengan warna background solid (100% bersih)
        img_np[cy1:cy2, cx1:cx2][dilated > 0] = bg_color.astype(np.uint8)

        # Masukkan mask stroke tipis ke lama_mask
        lama_mask[cy1:cy2, cx1:cx2] = np.maximum(lama_mask[cy1:cy2, cx1:cx2], dilated)

    return Image.fromarray(img_np), Image.fromarray(lama_mask, mode="L")


class InpaintProcessor:
    """
    Koordinator inpainting — Hybrid Solid Fill + LaMa Neural Inpainting.
    """

    def __init__(self, device: str = DEVICE):
        self.device = device
        self._lama: LaMaInpainter | None = None
        self._cv2: CV2Inpainter | None = None

    def _get_lama(self) -> LaMaInpainter:
        if self._lama is None:
            self._lama = LaMaInpainter(self.device)
        return self._lama

    def _get_cv2(self) -> CV2Inpainter:
        if self._cv2 is None:
            self._cv2 = CV2Inpainter()
        return self._cv2

    def process(
        self,
        image: Image.Image,
        detections: list[BubbleDetection],
        translation_results: list[TranslationResult],
    ) -> Image.Image:
        """
        Hapus teks asli dari semua bubble yang punya translate result.
        
        1. Solid Color Fill untuk bubble polos (100% bersih tanpa smudge)
        2. LaMa Neural Inpainting untuk sisa mask bertekstur
        """
        if not translation_results:
            print("[Inpaint] Tidak ada bubble yang di-translate — skip inpainting")
            return image

        filled_img, lama_mask = build_mask_and_clean_image(image, detections, translation_results)

        mask_arr = np.array(lama_mask)
        if mask_arr.max() == 0:
            print("[Inpaint] Solid Fill selesai (100% bersih) — skip LaMa")
            return filled_img

        coverage_pct = (mask_arr > 0).sum() / mask_arr.size * 100
        print(f"[Inpaint] LaMa mask coverage untuk area bertekstur: {coverage_pct:.1f}% gambar")

        try:
            lama = self._get_lama()
            result = lama.inpaint(filled_img, lama_mask)
            print(f"[Inpaint] LaMa selesai")
            return result

        except Exception as e:
            print(f"[Inpaint] LaMa error: {e}")
            if INPAINT_FALLBACK_TO_CV2:
                try:
                    cv2_inpainter = self._get_cv2()
                    result = cv2_inpainter.inpaint(filled_img, lama_mask)
                    return result
                except Exception:
                    return filled_img
            else:
                return filled_img
