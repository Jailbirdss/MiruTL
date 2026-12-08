"""
pipeline.py — Entry point CLI untuk manga translator pipeline (Fase 1).

Usage:
    python pipeline.py <input_image> [OPTIONS]

Options:
    --lang        Bahasa sumber: jp (default), ko, zh, auto
    --target      Bahasa target: id (default), en
    --output-dir  Folder output (default: output/)
    --device      Force device: auto (default), cpu, cuda
    --no-inpaint  Skip inpainting (untuk debug OCR/render cepat)
    --debug       Simpan semua intermediate files (default: aktif)

Output files di <output_dir>/<input_basename>/:
    _debug_detection.jpg   — gambar dengan bbox overlay
    _ocr.json              — raw OCR text per bubble
    _translated.json       — teks translated per bubble
    _debug_inpainted.jpg   — gambar setelah hapus teks asli
    _result.jpg            — gambar final (inpaint + render teks baru)

Contoh:
    python pipeline.py test_images/manga_page.jpg --lang jp --target id
    python pipeline.py test_images/manhwa_page.jpg --lang ko --target en --device cpu
"""

import argparse
import os
import sys
import time
from pathlib import Path


def parse_args():
    parser = argparse.ArgumentParser(
        description="Manga/Manhwa/Manhua translator — pipeline Fase 1",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    parser.add_argument(
        "input_image",
        help="Path ke gambar input (JPG, PNG, WebP, dll.)",
    )
    parser.add_argument(
        "--lang",
        choices=["jp", "ko", "zh", "auto"],
        default="jp",
        help="Bahasa sumber komik (default: jp)",
    )
    parser.add_argument(
        "--target",
        choices=["id", "en"],
        default="id",
        help="Bahasa target translate (default: id)",
    )
    parser.add_argument(
        "--output-dir",
        default="output",
        help="Folder output (default: output/)",
    )
    parser.add_argument(
        "--device",
        choices=["auto", "cpu", "cuda"],
        default="auto",
        help="Device komputasi (default: auto-detect)",
    )
    parser.add_argument(
        "--no-inpaint",
        action="store_true",
        help="Skip inpainting — berguna untuk debug OCR/render cepat",
    )
    parser.add_argument(
        "--no-freetext",
        action="store_true",
        help="Skip freetext/header di luar bubble (hanya translate speech bubble saja)",
    )
    parser.add_argument(
        "--include-sfx",
        action="store_true",
        help="Ikut translate SFX/efek suara (default: skip SFX agar tidak mengganggu artwork)",
    )
    parser.add_argument(
        "--confidence",
        type=float,
        default=None,
        help="Override confidence threshold detector (default dari config.py)",
    )
    parser.add_argument(
        "--glossary",
        type=str,
        default=None,
        metavar="PATH",
        help="Path ke custom glossary JSON per-project (di-merge dengan default glossary). "
             "Contoh: glossary/uma_project.json",
    )
    return parser.parse_args()


def setup_device(device_arg: str):
    """Set environment variable FORCE_CPU sebelum import modul pipeline."""
    if device_arg == "cpu":
        os.environ["FORCE_CPU"] = "1"
        print("[Pipeline] Device: CPU (dipaksa via --device cpu)")
    elif device_arg == "cuda":
        os.environ["FORCE_CPU"] = "0"
        print("[Pipeline] Device: CUDA (dipaksa via --device cuda)")
    else:
        # auto — config.py yang detect
        pass


def is_likely_sfx(text: str) -> bool:
    """
    Cek apakah teks raw OCR kemungkinan besar adalah SFX (onomatope bunyi latar).
    SFX manga khas:
    - Sangat pendek (1-4 karakter Kana/Hangul murni berulang)
    - Tidak mengandung Kanji/Kanji judul/kalimat utuh/tanda baca cerita
    - Contoh SFX: パカパカ, どよ, ドドド, ゴゴゴ, ズズズ, ギニャー
    """
    import re
    cleaned = text.strip("．.…〜~！!?！？ \t\n")
    if not cleaned:
        return True

    # Jika hanya 1-4 karakter Kana murni tanpa Kanji (misal どよ, パカパカ, パカラ)
    if len(cleaned) <= 4 and re.fullmatch(r"[\u3040-\u309F\u30A0-\u30FF]+", cleaned):
        return True

    return False


def run_pipeline(args):
    """Jalankan full pipeline CLI via pipeline.core."""
    from pipeline.core import run_pipeline as core_run
    return core_run(
        image_path=args.input_image,
        src_lang=args.lang,
        tgt_lang=args.target,
        output_dir=args.output_dir,
        no_inpaint=args.no_inpaint,
        confidence=args.confidence,
        glossary=getattr(args, "glossary", None)
    )



def main():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    args = parse_args()
    setup_device(args.device)
    run_pipeline(args)


if __name__ == "__main__":
    main()
