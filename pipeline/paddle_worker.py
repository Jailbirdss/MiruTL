"""
pipeline/paddle_worker.py — Subprocess Isolated Worker untuk PaddleOCR.

File ini SENGAJA terisolasi dari PyTorch / pipeline utama.
File ini HANYA me-load paddleocr untuk dipanggil via subprocess.run()
sehingga 100% bebas dari bentrok C++ DLL / CUDA memory collision dengan PyTorch di Windows.

Penggunaan CLI:
    python pipeline/paddle_worker.py --crops crop1.jpg crop2.jpg --lang korean
    Output stdout: JSON array [{"text": "...", "confidence": 0.95}, ...]
"""

import argparse
import json
import os
import sys
from pathlib import Path
from unittest.mock import MagicMock

# Paksa stdout & stderr menggunakan UTF-8 di Windows
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

# Mock albumentations.pytorch agar PaddleOCR tidak sengaja me-load torch di Windows
sys.modules["albumentations.pytorch"] = MagicMock()
sys.modules["albumentations.pytorch.transforms"] = MagicMock()

# Disable oneDNN & MKLDNN flags
os.environ["FLAGS_use_mkldnn"] = "0"
os.environ["FLAGS_use_onednn"] = "0"
os.environ["FLAGS_enable_pir_api"] = "0"


def main():
    parser = argparse.ArgumentParser(description="PaddleOCR Isolated Subprocess Worker")
    parser.add_argument("--crops", nargs="+", required=True, help="List path gambar crop bubble")
    parser.add_argument("--lang", default="korean", help="Bahasa PaddleOCR: korean, ch, en, japan")
    parser.add_argument("--use-gpu", action="store_true", help="Gunakan GPU jika tersedia")

    args = parser.parse_args()

    try:
        from paddleocr import PaddleOCR  # type: ignore[import-untyped]
    except ImportError as e:
        print(json.dumps({"error": f"ImportError paddleocr: {e}"}))
        sys.exit(1)

    # Inisialisasi PaddleOCR 2.x LTS
    # Note: lang='korean' untuk Korea, 'ch' untuk Cina, 'japan' untuk Jepang
    ocr = PaddleOCR(use_angle_cls=False, lang=args.lang, show_log=False)

    results = []
    for crop_path in args.crops:
        path = Path(crop_path)
        if not path.exists():
            results.append({"text": "", "confidence": 0.0})
            continue

        try:
            # PaddleOCR 2.x return list of [[box, (text, score)], ...]
            ocr_res = ocr.ocr(str(path), cls=False)
            if not ocr_res or not ocr_res[0]:
                results.append({"text": "", "confidence": 0.0})
                continue

            lines = []
            scores = []
            for line in ocr_res[0]:
                if line and len(line) >= 2:
                    text, score = line[1][0], line[1][1]
                    lines.append(str(text).strip())
                    scores.append(float(score))

            combined_text = " ".join(lines).strip()
            avg_score = sum(scores) / len(scores) if scores else 1.0
            results.append({"text": combined_text, "confidence": round(avg_score, 4)})
        except Exception as e:
            results.append({"text": "", "confidence": 0.0, "error": str(e)})

    # Output JSON ke stdout
    print(json.dumps(results, ensure_ascii=False))


if __name__ == "__main__":
    main()
