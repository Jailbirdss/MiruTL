"""
pipeline/renderer.py — Step 5: Render teks hasil translate ke posisi bubble asli dengan Typesetting Profesional.

Fitur:
- Dynamic Resolution & Bubble-Adaptive Font Sizing: Ukuran font otomatis menyesuaikan resolusi gambar (3K/4K/HD) & tinggi gelembung.
- Oval / Ellipse-Aware Word Wrapping: Membentuk paragraf melengkung (pendek di atas, lebar di tengah, pendek di bawah) sesuai bentuk gelembung komik.
- Dynamic Color Extraction: Mengambil warna teks & stroke outline asli untuk freetext/header.
- Professional Comic Typography: Terpusat presisi dengan line-spacing & stroke outline jernih.
"""

from __future__ import annotations

import math
import re
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from pipeline.config import (
    FONT_CANDIDATES,
    TEXT_COLOR,
    TEXT_STROKE_COLOR,
    TEXT_STROKE_WIDTH,
)
from pipeline.detector import BubbleDetection
from pipeline.translator import TranslationResult

CJK_KOREAN_FONTS = [
    "C:/Windows/Fonts/malgun.ttf",    # Malgun Gothic (Windows Standard Korean)
    "C:/Windows/Fonts/malgunbd.ttf",  # Malgun Gothic Bold
    "C:/Windows/Fonts/batang.ttc",    # Batang
    "C:/Windows/Fonts/gulim.ttc",     # Gulim
]

CJK_JAPANESE_FONTS = [
    "C:/Windows/Fonts/msgothic.ttc",  # MS Gothic (Windows Standard Japanese)
    "C:/Windows/Fonts/meiryo.ttc",    # Meiryo
    "C:/Windows/Fonts/yugothm.ttc",   # Yu Gothic
    "C:/Windows/Fonts/msmincho.ttc",  # MS Mincho
]

CJK_CHINESE_FONTS = [
    "C:/Windows/Fonts/msyh.ttc",      # Microsoft YaHei (Windows Standard Chinese)
    "C:/Windows/Fonts/simhei.ttf",    # SimHei
    "C:/Windows/Fonts/simsun.ttc",    # SimSun
]

FREETEXT_FONT_CANDIDATES = [
    "fonts/Bangers-Regular.ttf",
    "fonts/Anton-Regular.ttf",
    "fonts/Kalam-Bold.ttf",
    "C:/Windows/Fonts/ariblk.ttf",   # Arial Black
    "C:/Windows/Fonts/impact.ttf",   # Impact
    "C:/Windows/Fonts/arialbd.ttf",  # Arial Bold
]


def determine_smart_font_preset(text: str, is_freetext: bool = False) -> dict:
    """
    Menentukan preset font & style (is_bold, is_italic) awal secara cerdas berdasarkan konteks teks & label bubble:
    - SFX / Teks Bebas / Banyak Tanda Seru ('!!', '!?'): Font ekspresif bold (Bangers / AnimeAce)
    - Teks Bisikan / Dalam Kurung '(...)': Font miring (Italic)
    - Teks Narasi / Biasa: Font standar
    Hasilnya akan dikunci ke TranslationResult.font_family_override sehingga terikat permanen dan tidak berubah saat bubble digeser.
    """
    clean_t = text.strip()
    is_bold = False
    is_italic = False

    # 1. Cek bisikan (diawali '(' dan diakhiri ')' atau kata kunci bisik)
    if (clean_t.startswith("(") and clean_t.endswith(")")) or clean_t.startswith("（") and clean_t.endswith("）"):
        is_italic = True
    elif "..." in clean_t and len(clean_t) < 15:
        is_italic = True

    # 2. Cek teriak / SFX / Tanda Seru beruntun
    if "!!" in clean_t or "!?" in clean_t or "!?!" in clean_t or "！？" in clean_t:
        is_bold = True
    elif clean_t.isupper() and len(clean_t) > 3 and not is_italic:
        is_bold = True

    if is_freetext:
        is_bold = True

    return {
        "is_bold": is_bold,
        "is_italic": is_italic,
    }


def _load_font(
    size: int,
    is_freetext: bool = False,
    font_family: str | None = None,
    text: str = "",
    is_bold: bool = False,
    is_italic: bool = False,
) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """
    Load font dengan fallback chain cerdas:
    1. Cek jika font_family ditentukan pengguna (misal dari per-bubble edit / settings).
    2. Jika is_bold atau is_italic aktif, cari varian font tebal / miring yang sesuai.
    3. Deteksi otomatis aksara CJK pada teks (Hangul/Korean, Kana/Japanese, Hanzi/Chinese)
       dan prioritaskan font sistem CJK bawaan (Malgun Gothic, MS Gothic, Microsoft YaHei).
    4. Gunakan kandidat font komik (AnimeAce, etc.) untuk teks Latin.
    """
    candidates = []

    has_user_font = False
    if font_family and isinstance(font_family, str) and font_family.strip():
        ff = font_family.strip()
        candidates.append(ff)
        if not ff.startswith("fonts/") and not ff.startswith("C:"):
            candidates.append(f"fonts/{ff}")
            candidates.append(f"fonts/{ff}.ttf")
            candidates.append(f"fonts/{ff}.otf")
            candidates.append(f"fonts/{ff}-Regular.ttf")
            candidates.append(f"fonts/{ff}-Bold.ttf")
        has_user_font = True
        if is_bold and is_italic:
            candidates.insert(0, ff.replace(".ttf", "bi.ttf").replace("-Regular.ttf", "-BoldItalic.ttf"))
        elif is_bold:
            candidates.insert(0, ff.replace(".ttf", "bd.ttf").replace("-Regular.ttf", "-Bold.ttf"))
        elif is_italic:
            candidates.insert(0, ff.replace(".ttf", "i.ttf").replace("-Regular.ttf", "-Italic.ttf"))

    if text and not has_user_font:
        has_ko = bool(re.search(r"[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]", text))
        has_zh = bool(re.search(r"[\u4E00-\u9FFF]", text))
        # Exclude Katakana middle dot \u30FB when checking for Japanese text
        has_ja = bool(re.search(r"[\u3040-\u30FA\u30FC-\u30FF]", text))

        if has_ko:
            cjk_ko = ["C:/Windows/Fonts/malgunbd.ttf", "C:/Windows/Fonts/malgun.ttf", "C:/Windows/Fonts/batang.ttc"] if is_bold else CJK_KOREAN_FONTS
            candidates = cjk_ko + candidates
        elif has_zh:
            # Hitung dominasi: jika Hanzi >= Kana (atau tidak ada Kana), gunakan font ZH.
            # Ini menangani kasus terjemahan Mandarin yang berisi nama karakter JP (Katakana)
            # yang tidak diterjemahkan, tapi mayoritas teksnya tetap Hanzi.
            hanzi_count = len(re.findall(r"[\u4E00-\u9FFF]", text))
            kana_count = len(re.findall(r"[\u3040-\u30FA\u30FC-\u30FF]", text))
            if kana_count == 0 or hanzi_count >= kana_count:
                cjk_zh = ["C:/Windows/Fonts/msyhbd.ttc", "C:/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/simhei.ttf"] if is_bold else CJK_CHINESE_FONTS
                candidates = cjk_zh + candidates
            else:
                # Kana mendominasi → gunakan font JP
                cjk_ja = ["C:/Windows/Fonts/msgothic.ttc", "C:/Windows/Fonts/meiryo.ttc"]
                candidates = cjk_ja + candidates
        elif has_ja:
            cjk_ja = ["C:/Windows/Fonts/msgothic.ttc", "C:/Windows/Fonts/meiryo.ttc"]
            candidates = cjk_ja + candidates

    if is_bold:
        candidates.extend([
            "fonts/AnimeAce.ttf",
            "fonts/ComicNeue-Bold.ttf",
            "fonts/Cinzel-Bold.ttf",
            "fonts/Kalam-Bold.ttf",
            "fonts/Bangers-Regular.ttf",
            "fonts/Anton-Regular.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
            "C:/Windows/Fonts/comicbd.ttf",
        ])

    if is_italic:
        candidates.extend([
            "fonts/ComicNeue-Italic.ttf",
            "C:/Windows/Fonts/ariali.ttf",
            "C:/Windows/Fonts/comici.ttf",
        ])

    standard_candidates = (FREETEXT_FONT_CANDIDATES + FONT_CANDIDATES) if is_freetext else FONT_CANDIDATES
    candidates.extend(standard_candidates)

    for font_path in candidates:
        try:
            return ImageFont.truetype(font_path, size)
        except (IOError, OSError):
            continue

    return ImageFont.load_default()


def normalize_unicode_punctuation(text: str) -> str:
    """Normalize fullwidth / CJK punctuation into clean ASCII / Latin equivalents for comic fonts."""
    if not text:
        return ""
    # Map Japanese Katakana middle dot U+30FB '・' & bullet '•' to clean hyphen bullet '- '
    text = text.replace("・", "- ").replace("•", "- ")
    # Map Japanese horizontal bar U+2015 to standard em-dash U+2014 (yang didukung AnimeAce)
    text = text.replace("―", "—")
    # Fullwidth tilde & wave dash
    text = text.replace("〜", "~").replace("～", "~")
    # Ellipsis & leaders
    text = text.replace("…", "...").replace("‥", "..")
    # Fullwidth exclamation & question marks
    text = text.replace("！", "!").replace("？", "?")
    # Fullwidth colons, semicolons, commas, periods
    text = text.replace("：", ":").replace("；", ";").replace("，", ",").replace("．", ".")
    # Quotes
    text = text.replace("「", '"').replace("」", '"').replace("『", '"').replace("』", '"')
    text = text.replace("“", '"').replace("”", '"').replace("’", "'").replace("‘", "'")
    # Fullwidth spaces
    text = text.replace("\u3000", " ")
    return text


# ----------------------------------------------------------
# Ellipse / Oval Speech Bubble Word Wrapping
# ----------------------------------------------------------

def split_long_word(word: str) -> list[str]:
    """Hiphenasi suku kata alami untuk kata yang sangat panjang (length >= 8).
    Jika kata sudah mengandung hyphen (misal 'Shion-san', 'akhir-akhir'), split mengikuti hyphen tersebut agar tidak menghasilkan double-hyphen.
    """
    if len(word) < 8:
        return [word]
    # Jika kata sudah punya hyphen, split di hyphen agar tidak double dash
    if '-' in word:
        parts = word.split('-', 1)
        return [parts[0] + '-', parts[1]] if parts[1] else [word]
    mid = len(word) // 2
    return [word[:mid] + "-", word[mid:]]


def wrap_text_clean_comic(
    text: str,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    max_w: int,
    max_h: int,
    draw: ImageDraw.ImageDraw,
    allow_split: bool = False,
) -> list[str]:
    """
    Word-wrap teks komik murni:
    - Membentuk susunan baris melengkung oval/elips.
    - Menjaga kata tetap utuh (Pass 1), atau melakukan hiphenasi rapi jika kata sangat panjang (Pass 2).
    """
    # Detect true CJK text ratio (>30% of non-space chars) to prevent Katakana bullets U+30FB from disabling Latin word spaces
    cjk_chars = re.findall(r"[\u4E00-\u9FFF\u3040-\u30FA\u30FC-\u30FF\uAC00-\uD7A3]", text)
    non_space_len = len([c for c in text if not c.isspace()])
    cjk_ratio = len(cjk_chars) / max(1, non_space_len)
    has_cjk = cjk_ratio > 0.30

    if has_cjk:
        words = [c for c in text if c != ' ']
        if not words:
            return [""]
    else:
        raw_words = text.split()
        if not raw_words:
            return [""]

        words = []
        for w in raw_words:
            if allow_split and font.getlength(w) > max_w:
                words.extend(split_long_word(w))
            else:
                words.append(w)

    mbbox = draw.multiline_textbbox((0, 0), "Mg", font=font, spacing=4)
    line_height = (mbbox[3] - mbbox[1]) + 4
    max_possible_lines = max(1, max_h // line_height)

    best_lines = None
    for num_lines in range(1, max_possible_lines + 1):
        allowed_widths = []
        for i in range(num_lines):
            if num_lines == 1:
                factor = 0.95
            else:
                angle = (i + 0.5) * math.pi / num_lines
                factor = max(0.70, math.sin(angle))
            allowed_widths.append(int(max_w * factor))

        current_lines = []
        word_idx = 0

        for lw in allowed_widths:
            if word_idx >= len(words):
                break
            line_str = ""
            while word_idx < len(words):
                w = words[word_idx]
                if has_cjk:
                    cand = line_str + w
                else:
                    cand = w if not line_str else f"{line_str} {w}"
                if font.getlength(cand) <= lw or not line_str:
                    line_str = cand
                    word_idx += 1
                else:
                    break
            current_lines.append(line_str)

        if word_idx >= len(words):
            best_lines = current_lines
            break

    if best_lines is None:
        lines = []
        cur = ""
        for w in words:
            if has_cjk:
                cand = cur + w
            else:
                cand = w if not cur else f"{cur} {w}"
            if font.getlength(cand) <= max_w or not cur:
                cur = cand
            else:
                lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
        return lines

    return best_lines


def fit_text_in_bbox(
    text: str,
    bbox: tuple[int, int, int, int],
    is_freetext: bool = False,
    font_family: str | None = None,
    is_bold: bool = False,
    is_italic: bool = False,
    draw: ImageDraw.ImageDraw | None = None,
) -> tuple[str, ImageFont.FreeTypeFont | ImageFont.ImageFont, int]:
    """
    Cari font size terbesar + oval word-wrapping yang paling pas mengisi bbox gelembung.
    Menggunakan Dynamic Font Scaling adaptif terhadap tinggi bbox & resolusi gambar.
    """
    if draw is None:
        dummy_img = Image.new("RGB", (1, 1))
        draw = ImageDraw.Draw(dummy_img)

    x1, y1, x2, y2 = bbox
    bw = x2 - x1
    bh = y2 - y1

    padding_x = max(6, int(bw * 0.08))
    padding_y = max(6, int(bh * 0.08))

    # Jika gelembung berada di tepi paling luar gambar, tingkatkan padding
    if x1 <= 5 or x2 >= (draw.im.size[0] if hasattr(draw, 'im') else 1000) - 5:
        padding_x = max(16, int(bw * 0.16))

    max_w = bw - padding_x * 2
    max_h = bh - padding_y * 2

    if max_w <= 0 or max_h <= 0:
        font = _load_font(12, is_freetext=is_freetext, font_family=font_family, text=text, is_bold=is_bold, is_italic=is_italic)
        return text, font, 12

    dynamic_max_font = max(24, min(80, int(bh * 0.32)))
    dynamic_min_font = max(10, int(bh * 0.06))
    # Pass 1: Coba kata utuh tanpa hiphenasi (jika font butuh mengecil < 14px, pindah ke Pass 2 hiphenasi agar font tetap besar)
    pass1_min_font = max(14, int(bh * 0.10))

    best_font = None
    best_lines = []
    best_size = dynamic_min_font

    # Pass 1: Coba kata utuh tanpa hiphenasi (font tetap besar >= 18px)
    for size in range(dynamic_max_font, pass1_min_font - 1, -1):
        font = _load_font(size, is_freetext=is_freetext, font_family=font_family, text=text, is_bold=is_bold, is_italic=is_italic)
        lines = wrap_text_clean_comic(text, font, max_w, max_h, draw, allow_split=False)

        wrapped = "\n".join(lines)
        mbbox = draw.multiline_textbbox((0, 0), wrapped, font=font, spacing=4)
        total_h = mbbox[3] - mbbox[1]
        max_line_w = max(font.getlength(line) for line in lines) if lines else 0

        # Strict boundary enforcement: lebar baris terbanyak tidak boleh melebih max_w
        if total_h <= max_h and max_line_w <= max_w:
            best_font = font
            best_lines = lines
            best_size = size
            break

    # Pass 2: Jika kata sangat panjang/kalimat padat, aktifkan hiphenasi agar font tetap besar & muat di gelembung
    if best_font is None:
        for size in range(dynamic_max_font, dynamic_min_font - 1, -1):
            font = _load_font(size, is_freetext=is_freetext, font_family=font_family, text=text, is_bold=is_bold, is_italic=is_italic)
            lines = wrap_text_clean_comic(text, font, max_w, max_h, draw, allow_split=True)

            wrapped = "\n".join(lines)
            mbbox = draw.multiline_textbbox((0, 0), wrapped, font=font, spacing=4)
            total_h = mbbox[3] - mbbox[1]
            max_line_w = max(font.getlength(line) for line in lines) if lines else 0

            if total_h <= max_h and max_line_w <= max_w:
                best_font = font
                best_lines = lines
                best_size = size
                break

    if best_font is None:
        best_font = _load_font(dynamic_min_font, is_freetext=is_freetext, font_family=font_family, text=text, is_bold=is_bold, is_italic=is_italic)
        best_lines = wrap_text_clean_comic(text, best_font, max_w, max_h, draw, allow_split=True)
        best_size = dynamic_min_font

    return "\n".join(best_lines), best_font, best_size


def extract_text_colors(
    crop: Image.Image,
    is_freetext: bool = False,
    default_text_color: tuple[int, int, int] = TEXT_COLOR,
    default_stroke_color: tuple[int, int, int] = TEXT_STROKE_COLOR,
) -> tuple[tuple[int, int, int], tuple[int, int, int], int]:
    """
    Ekstrak warna teks (foreground) dan warna stroke/outline dari crop gambar asli (sebelum inpaint).
    Untuk speech bubble biasa (is_freetext=False), selalu gunakan teks hitam (0,0,0) dengan stroke putih.
    Untuk freetext/header (is_freetext=True), ekstrak warna asli dengan penegakan kontras wajib.
    """
    if not is_freetext:
        return (0, 0, 0), (255, 255, 255), 2

    import numpy as np

    img = crop.convert("RGB")
    arr = np.array(img)
    h, w, _ = arr.shape
    if h < 4 or w < 4:
        return default_text_color, default_stroke_color, TEXT_STROKE_WIDTH

    gray = np.dot(arr[..., :3], [0.299, 0.587, 0.114])

    top = gray[0, :]
    bottom = gray[-1, :]
    left = gray[:, 0]
    right = gray[:, -1]
    border_gray = np.concatenate([top, bottom, left, right])
    bg_lum = np.median(border_gray)

    diff = np.abs(gray - bg_lum)
    p90_diff = np.percentile(diff, 90)

    mask = diff >= max(p90_diff, 20.0)
    text_pixels = arr[mask]

    if len(text_pixels) < 5:
        fg_color = (0, 0, 0) if bg_lum > 128 else (255, 255, 255)
    else:
        fg_arr = np.median(text_pixels, axis=0).astype(int)
        fg_color = (int(fg_arr[0]), int(fg_arr[1]), int(fg_arr[2]))

    fg_lum = 0.299 * fg_color[0] + 0.587 * fg_color[1] + 0.114 * fg_color[2]

    if bg_lum > 128 and fg_lum > 140:
        fg_color = (0, 0, 0)
        stroke_color = (255, 255, 255)
    elif bg_lum <= 128 and fg_lum < 100:
        fg_color = (255, 255, 255)
        stroke_color = (0, 0, 0)
    else:
        stroke_color = (255, 255, 255) if fg_lum < 128 else (0, 0, 0)

    stroke_w = 3 if is_freetext else TEXT_STROKE_WIDTH
    return fg_color, stroke_color, stroke_w


def get_bubble_interior_bbox(img_array: np.ndarray, bbox: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    """Cari batas interior area gelembung (Color-Agnostic: putih, cyan, pink, kuning) agar teks tidak pernah keluar menimpa rambut/background gelap."""
    x1, y1, x2, y2 = bbox
    h_img, w_img, _ = img_array.shape
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(w_img, x2), min(h_img, y2)
    bw, bh = x2 - x1, y2 - y1

    if bw <= 10 or bh <= 10:
        return x1, y1, x2, y2

    crop = img_array[y1:y2, x1:x2]
    if crop.size == 0:
        return x1, y1, x2, y2

    gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY)
    
    top = gray[0, :]
    bottom = gray[-1, :]
    left = gray[:, 0]
    right = gray[:, -1]
    border = np.concatenate([top, bottom, left, right])
    bg_lum = float(np.median(border))

    mask = (np.abs(gray.astype(np.float32) - bg_lum) < 35.0)

    ys, xs = np.where(mask)
    if len(xs) == 0 or len(ys) == 0:
        return x1, y1, x2, y2

    ix1 = x1 + int(np.min(xs))
    ix2 = x1 + int(np.max(xs))
    iy1 = y1 + int(np.min(ys))
    iy2 = y1 + int(np.max(ys))

    # Safety floor: tidak boleh memotong lebih dari 15% dari bbox asli
    ix1 = max(x1, min(x1 + int(bw * 0.15), ix1))
    ix2 = min(x2, max(x2 - int(bw * 0.15), ix2))
    iy1 = max(y1, min(y1 + int(bh * 0.15), iy1))
    iy2 = min(y2, max(y2 - int(bh * 0.15), iy2))

    # Fallback ke bbox asli jika interior yang terdeteksi terlalu kecil (< 60% area asli)
    # Ini mencegah kasus di mana background bubble beragam (ada teks Jepang sisa) sehingga
    # bbox interior mengerut dan teks terjemahan keluar dari boundary gelembung.
    ibw, ibh = ix2 - ix1, iy2 - iy1
    if ibw * ibh < bw * bh * 0.60:
        # Gunakan bbox asli dengan inset kecil saja
        inset = max(4, int(min(bw, bh) * 0.05))
        return (max(0, x1 + inset), max(0, y1 + inset),
                min(w_img, x2 - inset), min(h_img, y2 - inset))

    return ix1, iy1, ix2, iy2


def _parse_color_hex(color_str: str | None, default_tuple: tuple) -> tuple | None:
    if not color_str or not isinstance(color_str, str):
        return default_tuple
    color_str = color_str.strip().lower()
    if color_str in ("transparent", "none", "0"):
        return None
    if color_str.startswith("#"):
        color_str = color_str[1:]
    if len(color_str) == 6:
        try:
            return (int(color_str[:2], 16), int(color_str[2:4], 16), int(color_str[4:6], 16))
        except ValueError:
            pass
    return default_tuple


# ----------------------------------------------------------
# Render Main Entry Point
# ----------------------------------------------------------

def render_translations(
    image: Image.Image,
    detections: list[BubbleDetection],
    translation_results: list[TranslationResult],
    original_image: Image.Image | None = None,
    font_family: str | None = None,
    text_case: str | None = None,
) -> Image.Image:
    """
    Render semua teks translate ke gambar (sudah ter-inpaint) dengan typesetting profesional.
    """
    import cv2
    import numpy as np

    result = image.copy().convert("RGB")
    draw = ImageDraw.Draw(result)

    det_by_idx = {d.idx: d for d in detections}
    orig_np = np.array(original_image.convert("RGB")) if original_image is not None else np.array(result)

    # 1. Kumpulkan semua task render
    render_tasks = []

    for tr in translation_results:
        idx = tr.bubble_idx
        if idx not in det_by_idx:
            continue

        det = det_by_idx[idx]
        img_w, img_h = result.size
        bx1, by1, bx2, by2 = det.bbox
        bx1 = max(0, min(img_w - 1, int(bx1)))
        by1 = max(0, min(img_h - 1, int(by1)))
        bx2 = max(bx1 + 1, min(img_w, int(bx2)))
        by2 = max(by1 + 1, min(img_h, int(by2)))
        bbox = (bx1, by1, bx2, by2)

        text = normalize_unicode_punctuation(tr.translated)

        effective_case = getattr(tr, 'text_case_override', None) or text_case
        if effective_case == "uppercase":
            text = text.upper()
        elif effective_case == "sentence" and text:
            # Capitalize first letter of each sentence
            parts = text.split('. ')
            text = '. '.join([p[0].upper() + p[1:] if p else p for p in parts])

        if text.strip() == "__ORIGINAL__":
            if original_image is not None:
                try:
                    x1, y1, x2, y2 = bbox
                    orig_crop = original_image.crop((x1, y1, x2, y2))
                    result.paste(orig_crop, (x1, y1))
                except Exception as e:
                    print(f"[Renderer] WARNING: Gagal paste balon komik asli #{idx}: {e}")
            continue

        if not text.strip():
            continue

        # Skip jika hanya tanda baca murni (misal '...', '……')
        cleaned_punct = re.sub(r'[\s\.\…\ー\-\!\?\,\;\:\~]', '', text)
        if not cleaned_punct:
            continue

        is_freetext = (det.label == "text_free")

        # Ekstrak interior murni gelembung
        int_bbox = get_bubble_interior_bbox(orig_np, bbox) if not is_freetext else bbox

        text_color = TEXT_COLOR
        stroke_color = TEXT_STROKE_COLOR
        stroke_w = TEXT_STROKE_WIDTH

        if original_image is not None:
            try:
                crop = original_image.crop(bbox)
                text_color, stroke_color, stroke_w = extract_text_colors(crop, is_freetext=is_freetext)
            except Exception:
                pass

        tc_override = getattr(tr, 'textColor', None)
        sc_override = getattr(tr, 'strokeColor', None)
        if tc_override:
            parsed_tc = _parse_color_hex(tc_override, text_color)
            if parsed_tc is not None:
                text_color = parsed_tc
        if sc_override:
            parsed_sc = _parse_color_hex(sc_override, stroke_color)
            if parsed_sc is None:
                stroke_w = 0
            else:
                stroke_color = parsed_sc

        bubble_font_family = getattr(tr, 'font_family_override', None) or font_family
        
        # Smart font preset matching (bold/italic) jika belum di-override manual
        smart_preset = determine_smart_font_preset(text, is_freetext=is_freetext)
        is_bold = getattr(tr, 'is_bold', None)
        if is_bold is None:
            is_bold = smart_preset['is_bold']
            tr.is_bold = is_bold
            
        is_italic = getattr(tr, 'is_italic', None)
        if is_italic is None:
            is_italic = smart_preset['is_italic']
            tr.is_italic = is_italic

        font_override = getattr(tr, 'font_size_override', None)
        if font_override is not None and isinstance(font_override, int) and font_override >= 0:
            font_size = font_override
            if font_size == 0:
                wrapped_text = ""
                font = _load_font(1, is_freetext=is_freetext, font_family=bubble_font_family, text=text, is_bold=is_bold, is_italic=is_italic)
            else:
                font = _load_font(font_size, is_freetext=is_freetext, font_family=bubble_font_family, text=text, is_bold=is_bold, is_italic=is_italic)
                x1, y1, x2, y2 = int_bbox
                bw, bh = x2 - x1, y2 - y1
                padding_x = max(4, int(bw * 0.08))
                padding_y = max(4, int(bh * 0.08))
                max_w = bw - padding_x * 2
                max_h = bh - padding_y * 2
                lines = wrap_text_clean_comic(text, font, max_w, max_h, draw, allow_split=True)
                wrapped_text = "\n".join(lines)
        else:
            wrapped_text, font, font_size = fit_text_in_bbox(text, int_bbox, is_freetext=is_freetext, font_family=bubble_font_family, is_bold=is_bold, is_italic=is_italic, draw=draw)

        tr.fitted_font_size = font_size

        render_tasks.append({
            'idx': idx,
            'text': text,
            'bbox': int_bbox,
            'font': font,
            'font_size': font_size,
            'has_override': font_override is not None and isinstance(font_override, int) and font_override > 0,
            'wrapped_text': wrapped_text,
            'text_color': text_color,
            'stroke_color': stroke_color,
            'stroke_w': stroke_w,
            'is_freetext': is_freetext,
            'is_bold': is_bold,
            'is_italic': is_italic,
            'offset_x': getattr(tr, 'offset_x', 0) or 0,
            'offset_y': getattr(tr, 'offset_y', 0) or 0,
            'rotation': getattr(tr, 'rotation', 0.0) or 0.0,
        })

    if not render_tasks:
        return result

    # 2. Harmonisasi font size se-halaman (hanya jika median font size memadai >= 22px)
    sizes = [t['font_size'] for t in render_tasks if not t['is_freetext']]
    if sizes:
        median_sz = int(np.median(sizes))
        if median_sz >= 22:
            font_ceiling = int(median_sz * 1.35)

            for t in render_tasks:
                if not t['is_freetext'] and not t.get('has_override') and t['font_size'] > font_ceiling:
                    # Re-fit dengan ceiling font size yang seimbang
                    t['font_size'] = font_ceiling
                    t['font'] = _load_font(font_ceiling, is_freetext=False, font_family=font_family, text=t['text'], is_bold=t.get('is_bold', False), is_italic=t.get('is_italic', False))
                    x1, y1, x2, y2 = t['bbox']
                    bw, bh = x2 - x1, y2 - y1
                    padding_x = max(6, int(bw * 0.08))
                    padding_y = max(6, int(bh * 0.08))
                    max_w = bw - padding_x * 2
                    max_h = bh - padding_y * 2
                    lines = wrap_text_clean_comic(t['text'], t['font'], max_w, max_h, draw, allow_split=True)
                    t['wrapped_text'] = "\n".join(lines)

    # 3. Render ke gambar
    rendered_count = 0
    img_w, img_h = result.size

    for t in render_tasks:
        x1, y1, x2, y2 = t['bbox']
        wrapped_text = t['wrapped_text']
        font = t['font']

        text_bbox = draw.multiline_textbbox((0, 0), wrapped_text, font=font, spacing=4)
        text_w = text_bbox[2] - text_bbox[0]
        text_h = text_bbox[3] - text_bbox[1]

        bubble_w = x2 - x1
        bubble_h = y2 - y1
        ox = t.get('offset_x', 0)
        oy = t.get('offset_y', 0)
        text_x = x1 + (bubble_w - text_w) // 2 + ox
        text_y = y1 + (bubble_h - text_h) // 2 + oy

        text_x = max(8, min(img_w - text_w - 8, text_x))
        text_y = max(8, min(img_h - text_h - 8, text_y))

        stroke_w = t['stroke_w']
        rotation_angle = t.get('rotation', 0.0) or 0.0

        if rotation_angle != 0:
            # Render rotated text on transparent RGBA layer
            pad = stroke_w + 16
            layer_w = text_w + pad * 2
            layer_h = text_h + pad * 2
            txt_layer = Image.new("RGBA", (layer_w, layer_h), (0, 0, 0, 0))
            l_draw = ImageDraw.Draw(txt_layer)
            lx, ly = pad, pad

            if stroke_w > 0:
                for dx in range(-stroke_w, stroke_w + 1):
                    for dy in range(-stroke_w, stroke_w + 1):
                        if dx == 0 and dy == 0:
                            continue
                        l_draw.multiline_text((lx + dx, ly + dy), wrapped_text, font=font, fill=t['stroke_color'], align="center", spacing=4)

            if t.get('is_bold'):
                for bdx, bdy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                    l_draw.multiline_text((lx + bdx, ly + bdy), wrapped_text, font=font, fill=t['text_color'], align="center", spacing=4)

            l_draw.multiline_text((lx, ly), wrapped_text, font=font, fill=t['text_color'], align="center", spacing=4)

            # Rotate with bicubic resampling
            rotated_layer = txt_layer.rotate(-rotation_angle, expand=True, resample=Image.BICUBIC)
            rw, rh = rotated_layer.size
            paste_x = text_x + (text_w - rw) // 2
            paste_y = text_y + (text_h - rh) // 2

            result.paste(rotated_layer, (paste_x, paste_y), rotated_layer)
        else:
            if stroke_w > 0:
                for dx in range(-stroke_w, stroke_w + 1):
                    for dy in range(-stroke_w, stroke_w + 1):
                        if dx == 0 and dy == 0:
                            continue
                        draw.multiline_text(
                            (text_x + dx, text_y + dy),
                            wrapped_text,
                            font=font,
                            fill=t['stroke_color'],
                            align="center",
                            spacing=4,
                        )

            # Faux-bolding: jika is_bold aktif, tambahkan offset 1px penebal warna teks
            if t.get('is_bold'):
                for bdx, bdy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                    draw.multiline_text(
                        (text_x + bdx, text_y + bdy),
                        wrapped_text,
                        font=font,
                        fill=t['text_color'],
                        align="center",
                        spacing=4,
                    )

            draw.multiline_text(
                (text_x, text_y),
                wrapped_text,
                font=font,
                fill=t['text_color'],
                align="center",
                spacing=4,
            )

        font_name = getattr(font, "path", "default")
        font_base = Path(font_name).name if isinstance(font_name, str) else "default"
        print(f"[Render] Bubble #{t['idx']}: font={font_base} {t['font_size']}px, color={t['text_color']}")
        rendered_count += 1

    print(f"[Render] Selesai: {rendered_count}/{len(translation_results)} bubble di-render")
    return result
