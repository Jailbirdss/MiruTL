"""
pipeline/config.py — Device detection & global settings.

Diimport oleh semua modul pipeline. Menentukan apakah run di GPU atau CPU
sekali di sini, biar semua modul konsisten dan mudah di-override.
"""

import os
import torch  # type: ignore[import-untyped]
from dotenv import load_dotenv  # type: ignore[import-untyped]

load_dotenv()  # load .env kalau ada

# ----------------------------------------------------------
# Device detection
# ----------------------------------------------------------
# Bisa di-override dari CLI via environment variable FORCE_CPU=1
# atau langsung set DEVICE sebelum import modul lain

_force_cpu = os.getenv("FORCE_CPU", "0") == "1"

GPU_NAME: str | None
VRAM_GB: float
DEVICE: str
DEVICE_INFO: str

if not _force_cpu and torch.cuda.is_available():
    DEVICE = "cuda"
    GPU_NAME = torch.cuda.get_device_name(0)
    VRAM_GB = torch.cuda.get_device_properties(0).total_memory / 1024**3  # type: ignore[operator]
    DEVICE_INFO = f"GPU: {GPU_NAME} ({VRAM_GB:.1f} GB VRAM)"
else:
    DEVICE = "cpu"
    GPU_NAME = None
    VRAM_GB = 0.0
    DEVICE_INFO = "CPU-only mode (lebih lambat, terutama di inpainting)"

# ----------------------------------------------------------
# Model paths & settings
# ----------------------------------------------------------

# Detector: RT-DETR dari HuggingFace comic-translate project
DETECTOR_MODEL_ID = "ogkalu/comic-text-and-bubble-detector"

# Threshold confidence untuk deteksi bubble
# 0.45 — cukup ketat untuk menghindari false positive dekoratif (bracket/panel outline),
# tapi masih cukup liberal untuk tidak miss bubble asli yang agak blur/kecil
DETECTOR_CONFIDENCE_THRESHOLD = 0.45

# Label yang dianggap sebagai teks/bubble yang akan diterjemahkan
# Termasuk text_free agar header/freetext/narasi tanpa bubble juga terdeteksi
BUBBLE_LABELS = {"text_bubble", "bubble", "speech_bubble", "text_free"}

# ----------------------------------------------------------
# OCR settings
# ----------------------------------------------------------

# Ukuran minimum bubble (pixel area) untuk di-OCR
# Filter bubble terlalu kecil yang mungkin false positive
MIN_BUBBLE_AREA = 500  # px²

# ----------------------------------------------------------
# Inpainting settings
# ----------------------------------------------------------

# Ekspansi mask di luar bbox bubble (pixel) — biar edges teks juga ke-inpaint
MASK_PADDING = 4  # px

# Kalau LaMa gagal (import error, OOM, dll), fallback ke cv2.inpaint
INPAINT_FALLBACK_TO_CV2 = True

# ----------------------------------------------------------
# Render settings
# ----------------------------------------------------------

# Font candidates untuk dialog biasa (urutan fallback)
FONT_CANDIDATES = [
    "fonts/AnimeAce.ttf",
    "fonts/CinzelDecorative-Bold.ttf",
    "fonts/Cinzel-Bold.ttf",
    "fonts/EBGaramond-Bold.ttf",
    "fonts/ComicNeue-Bold.ttf",
    "fonts/Kalam-Bold.ttf",
    "fonts/Kalam-Regular.ttf",
    "fonts/Caveat-Bold.ttf",
    "fonts/Bangers-Regular.ttf",
    "fonts/Anton-Regular.ttf",
    "C:/Windows/Fonts/comic.ttf",    # Comic Sans MS (Windows)
    "C:/Windows/Fonts/arial.ttf",    # Arial fallback
]

# Font size awal sebelum auto-shrink
FONT_SIZE_MAX = 24
FONT_SIZE_MIN = 8

# Padding di dalam bubble sebelum teks (pixel dari tepi bbox)
TEXT_PADDING = 8

# Target rasio pengisian tinggi bubble (0.0-1.0).
# Renderer pilih font size yang mengisi ~60% tinggi bubble, BUKAN font terbesar
# yang muat. 0.6 = balance: cukup besar untuk readable, tapi lega enough biar
# teks nggak berjejal di bubble sempit (yang butuh banyak baris).
# 0.7 terlalu padat untuk bubble sempit (7+ baris), 0.5 terlalu kekecilan.
TEXT_FILL_RATIO_TARGET = 0.6

# Warna teks (MVP: hitam di atas bubble putih)
TEXT_COLOR = (0, 0, 0)        # RGB
TEXT_STROKE_COLOR = (255, 255, 255)  # outline putih tipis untuk readability
TEXT_STROKE_WIDTH = 1

from pathlib import Path
OUTPUT_DIR = Path("output")

