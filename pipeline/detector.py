"""
pipeline/detector.py — Step 1: Deteksi lokasi speech bubble di gambar komik.

Model: ogkalu2/comic-text-and-bubble-detector (RT-DETR-v2)
Dilatih dari ±11k gambar campuran manga/manhwa/manhua/webtoon/comic Barat.
Dipilih karena project ini butuh support tiga format sekaligus, bukan cuma manga Jepang.

Trade-off vs comic-text-detector/manga-image-translator:
- Model itu lebih akurat untuk manga Jepang spesifik
- Tapi akurasinya diperkirakan drop di manhwa/manhua karena beda gaya bubble
- RT-DETR yang ini lebih generalis karena data training-nya lebih beragam

Output: list BubbleDetection per gambar (bbox + label + confidence)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Optional


import torch # type: ignore[import-untyped]
from PIL import Image, ImageDraw

from pipeline.config import (
    BUBBLE_LABELS,
    DEVICE,
    DEVICE_INFO,
    DETECTOR_CONFIDENCE_THRESHOLD,
    DETECTOR_MODEL_ID,
    MIN_BUBBLE_AREA,
)


@dataclass
class BubbleDetection:
    """Satu bubble yang terdeteksi."""
    bbox: tuple[int, int, int, int]   # (x1, y1, x2, y2) dalam pixel absolut
    label: str                         # label dari model, mis. "text_bubble"
    confidence: float
    idx: int = 0                       # index urutan dalam gambar (untuk referensi ke OCR output)

    @property
    def area(self) -> int:
        x1, y1, x2, y2 = self.bbox
        return max(0, x2 - x1) * max(0, y2 - y1)

    @property
    def width(self) -> int:
        return self.bbox[2] - self.bbox[0]

    @property
    def height(self) -> int:
        return self.bbox[3] - self.bbox[1]

    @property
    def center(self) -> tuple[int, int]:
        x1, y1, x2, y2 = self.bbox
        return ((x1 + x2) // 2, (y1 + y2) // 2)


class BubbleDetector:
    """
    Wrapper untuk RT-DETR speech bubble detector.
    Model di-load sekali saat inisialisasi, bisa dipakai berkali-kali.
    """

    def __init__(self, model_id: str = DETECTOR_MODEL_ID, device: str = DEVICE):
        self.device = device
        self.model_id = model_id
        # Optional karena lazy-load: None sampai _load_model() dipanggil.
        # Pakai Any karena transformers factory (AutoModelForObjectDetection.from_pretrained)
        # return base class generik — method spesifik (.to/.eval/__call__/post_process_object_detection)
        # baru ada di subclass konkret yang dipilih runtime per model. Duck-typing, bukan stub statis.
        self._model: Optional[Any] = None
        self._processor: Optional[Any] = None
        print(f"[Detector] Inisialisasi — Device: {DEVICE_INFO}")
        print(f"[Detector] Model: {model_id}")

    def _load_model(self):
        """Lazy load model — baru di-load saat pertama kali detect() dipanggil."""
        if self._model is not None:
            return

        from transformers import AutoModelForObjectDetection, AutoImageProcessor  # type: ignore[import-untyped]

        print(f"[Detector] Loading model dari HuggingFace (pertama kali butuh download ~500MB)...")

        self._processor = AutoImageProcessor.from_pretrained(self.model_id)
        self._model = AutoModelForObjectDetection.from_pretrained(self.model_id)
        assert self._model is not None and self._processor is not None
        self._model = self._model.to(self.device)
        # Re-assert setelah .to() karena reassign bisa me-reset narrowing Pylance
        assert self._model is not None
        self._model.eval()  # type: ignore[union-attr]

        print(f"[Detector] Model loaded. Labels: {self._model.config.id2label}")  # type: ignore[union-attr]

    def detect(
        self,
        image: Image.Image,
        confidence_threshold: float = DETECTOR_CONFIDENCE_THRESHOLD,
    ) -> list[BubbleDetection]:
        """
        Deteksi speech bubble di gambar.

        Args:
            image: PIL Image (RGB)
            confidence_threshold: minimum confidence untuk include deteksi

        Returns:
            List BubbleDetection yang sudah difilter (hanya text_bubble, area >= MIN_BUBBLE_AREA)
        """
        self._load_model()

        # _load_model() menjamin keduanya terisi; assert bantu Pylance narrow None -> tipe konkret
        assert self._model is not None and self._processor is not None

        # Pastikan RGB (bukan RGBA atau grayscale)
        if image.mode != "RGB":
            image = image.convert("RGB")

        img_w, img_h = image.size

        # Preprocess & inference
        with torch.no_grad():
            inputs = self._processor(images=image, return_tensors="pt")
            inputs = {k: v.to(self.device) for k, v in inputs.items()}
            outputs = self._model(**inputs)

        # Post-process: convert ke bounding boxes
        target_sizes = torch.tensor([[img_h, img_w]]).to(self.device)
        results = self._processor.post_process_object_detection(
            outputs,
            threshold=confidence_threshold,
            target_sizes=target_sizes,
        )[0]  # batch size 1, ambil index 0

        detections: list[BubbleDetection] = []
        id2label = self._model.config.id2label  # type: ignore[union-attr]

        for score, label_id, box in zip(
            results["scores"], results["labels"], results["boxes"]
        ):
            label = id2label[label_id.item()].lower()
            score_val = score.item()

            # Hanya ambil bubble label (filter free text, panel border, dll)
            # Cek apakah label mengandung kata kunci bubble
            is_bubble = any(kw in label for kw in BUBBLE_LABELS) or label in BUBBLE_LABELS
            if not is_bubble:
                continue

            # Convert ke int pixel coords (clamp ke boundary gambar)
            x1, y1, x2, y2 = box.tolist()
            x1 = max(0, int(x1))
            y1 = max(0, int(y1))
            x2 = min(img_w, int(x2))
            y2 = min(img_h, int(y2))

            detection = BubbleDetection(
                bbox=(x1, y1, x2, y2),
                label=label,
                confidence=score_val,
            )

            # Filter bubble terlalu kecil (kemungkinan false positive)
            if detection.area < MIN_BUBBLE_AREA:
                continue

            detections.append(detection)

        # Apply Non-Maximum Suppression (NMS) untuk menghilangkan duplikat/overlapping bubbles
        detections = apply_nms(detections, iou_threshold=0.4)

        # Sort dari atas ke bawah, kiri ke kanan (urutan baca natural)
        detections.sort(key=lambda d: (d.bbox[1], d.bbox[0]))

        # Assign index
        for i, det in enumerate(detections):
            det.idx = i

        print(f"[Detector] Ditemukan {len(detections)} speech bubble (setelah NMS deduplikasi)")
        return detections


def compute_box_overlap(boxA: tuple[int, int, int, int], boxB: tuple[int, int, int, int]) -> tuple[float, float]:
    """
    Hitung (IoU, IoSB) antara dua bounding box.
    - IoU: Intersection over Union
    - IoSB: Intersection over Smaller Box (Coverage Ratio / Containment)
    """
    xA = max(boxA[0], boxB[0])
    yA = max(boxA[1], boxB[1])
    xB = min(boxA[2], boxB[2])
    yB = min(boxA[3], boxB[3])

    interArea = max(0, xB - xA) * max(0, yB - yA)
    if interArea == 0:
        return 0.0, 0.0

    boxAArea = (boxA[2] - boxA[0]) * (boxA[3] - boxA[1])
    boxBArea = (boxB[2] - boxB[0]) * (boxB[3] - boxB[1])
    smallerArea = min(boxAArea, boxBArea)

    iou = interArea / float(boxAArea + boxBArea - interArea)
    iosb = interArea / float(smallerArea) if smallerArea > 0 else 0.0

    return iou, iosb


def apply_nms(detections: list[BubbleDetection], iou_threshold: float = 0.35, iosb_threshold: float = 0.60) -> list[BubbleDetection]:
    """
    Non-Maximum Suppression (NMS) yang mendukung:
    1. Standard IoU overlap (> iou_threshold)
    2. Nested containment / sub-boxes (> iosb_threshold) — misal detector mendeteksi
       sekaligus bubble luar dan teks dalam di tempat yang sama.
    """
    if not detections:
        return []

    # Prefer label 'text_bubble' atau 'bubble', lalu confidence
    sorted_dets = sorted(
        detections,
        key=lambda d: (1 if "text_bubble" in d.label else 0, d.confidence, d.area),
        reverse=True,
    )
    keep: list[BubbleDetection] = []

    for det in sorted_dets:
        overlap = False
        for kept in keep:
            iou, iosb = compute_box_overlap(det.bbox, kept.bbox)
            if iou > iou_threshold or iosb > iosb_threshold:
                overlap = True
                break
        if not overlap:
            keep.append(det)

    return keep


def draw_debug_overlay(
    image: Image.Image,
    detections: list[BubbleDetection],
) -> Image.Image:
    """
    Buat gambar debug dengan bounding box overlay untuk validasi visual.
    Warna kotak: hijau. Label + confidence ditampilkan di atas bbox.
    """
    debug_img = image.copy().convert("RGBA")
    overlay = Image.new("RGBA", debug_img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    for det in detections:
        x1, y1, x2, y2 = det.bbox
        # Kotak semi-transparan
        draw.rectangle([x1, y1, x2, y2], outline=(0, 220, 80, 255), width=3)
        draw.rectangle([x1, y1, x2, y2], fill=(0, 220, 80, 30))

        # Label text
        label_text = f"#{det.idx} {det.label} {det.confidence:.2f}"
        # Background label
        text_y = max(0, y1 - 18)
        draw.rectangle([x1, text_y, x1 + len(label_text) * 6 + 4, text_y + 16], fill=(0, 220, 80, 200))
        draw.text((x1 + 2, text_y + 1), label_text, fill=(0, 0, 0, 255))

    result = Image.alpha_composite(debug_img, overlay)
    return result.convert("RGB")