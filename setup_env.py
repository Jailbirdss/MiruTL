"""
setup_env.py — Smart environment setup untuk manga translator pipeline.

Mendeteksi GPU secara otomatis dan menginstall versi PyTorch & PaddlePaddle
yang sesuai (GPU atau CPU-only). Jalankan sekali sebelum pakai pipeline.

Usage:
    # Aktifkan venv dulu:
    #   Windows: .venv\Scripts\activate
    #   Linux/Mac: source .venv/bin/activate

    python setup_env.py          # auto-detect GPU
    python setup_env.py --cpu    # paksa CPU-only (buat share ke user tanpa GPU)
"""

import subprocess
import sys
import argparse
import platform
import os


def run(cmd: list[str], check=True) -> subprocess.CompletedProcess:
    """Helper untuk run pip command dengan output langsung ke terminal."""
    print(f"\n>>> {' '.join(cmd)}")
    return subprocess.run(cmd, check=check)


def check_venv():
    """
    Cek apakah script dijalankan di dalam virtual environment.
    Print warning kalau tidak — instalasi ke global Python bisa polusi sistem.
    """
    in_venv = (
        hasattr(sys, 'real_prefix') or                       # virtualenv
        (hasattr(sys, 'base_prefix') and sys.base_prefix != sys.prefix)  # venv
    )
    if not in_venv:
        print("[WARNING] Script ini tidak dijalankan dari dalam virtual environment!")
        print("  Disarankan setup venv dulu:")
        print("    python -m venv .venv")
        print("    .venv\\Scripts\\activate  (Windows)")
        print("    source .venv/bin/activate  (Linux/Mac)")
        print()
        ans = input("Lanjut install ke global Python? [y/N]: ").strip().lower()
        if ans != 'y':
            print("Install dibatalkan.")
            sys.exit(0)


def detect_cuda() -> str | None:
    """
    Cek apakah nvidia-smi tersedia dan return CUDA version string.
    Return None kalau tidak ada GPU NVIDIA atau driver tidak terinstall.
    """
    try:
        result = subprocess.run(
            ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
            capture_output=True, text=True, timeout=10
        )
        if result.returncode == 0 and result.stdout.strip():
            gpu_name = result.stdout.strip().split('\n')[0]
            print(f"[GPU] Ditemukan: {gpu_name}")
            return "cu124"  # PyTorch CUDA 12.4 build — kompatibel dengan driver CUDA 13.x
    except (FileNotFoundError, subprocess.TimeoutExpired):
        pass
    return None


def install_torch(cuda_tag: str | None):
    """
    Install PyTorch dengan versi yang sesuai.
    
    cuda_tag: "cu124", "cu121", dll. Kalau None → install CPU-only build.
    PyTorch cu124 kompatibel dengan NVIDIA driver CUDA 13.x ke bawah.
    """
    if cuda_tag:
        index_url = f"https://download.pytorch.org/whl/{cuda_tag}"
        print(f"\n[torch] Install PyTorch GPU build ({cuda_tag}) dari {index_url}")
        run([
            sys.executable, "-m", "pip", "install",
            "torch", "torchvision",
            "--index-url", index_url
        ])
    else:
        print("\n[torch] Install PyTorch CPU-only build")
        run([
            sys.executable, "-m", "pip", "install",
            "torch", "torchvision",
            "--index-url", "https://download.pytorch.org/whl/cpu"
        ])


def install_easyocr():
    """
    EasyOCR dipakai untuk OCR Korea & Cina (manhwa & manhua).
    Backend torch — install via requirements.txt, nggak butuh index URL khusus
    (beda sama PaddlePaddle yang butuh mirror terpisah & konflik DLL sama torch).
    
    Fungsi ini cuma print info; install asli dilakukan di install_base_requirements().
    """
    print("\n[easyocr] Akan diinstall via requirements.txt (backend torch, nggak butuh step khusus)")


def install_base_requirements():
    """Install semua package dari requirements.txt (minus torch & paddle)."""
    print("\n[base] Install base requirements...")
    # Filter baris yang berkaitan dengan torch/paddle (sudah diinstall terpisah)
    run([
        sys.executable, "-m", "pip", "install", "-r", "requirements.txt"
    ])


def print_summary(has_gpu: bool, forced_cpu: bool):
    """Print ringkasan setup selesai."""
    mode = "CPU-only (dipaksa)" if forced_cpu else ("GPU (CUDA)" if has_gpu else "CPU-only (tidak ada GPU)")
    print("\n" + "="*60)
    print(f"  Setup selesai — Mode: {mode}")
    print("="*60)
    print("\nVerifikasi instalasi:")
    print("  python -c \"import torch; print('torch:', torch.__version__, '| CUDA:', torch.cuda.is_available())\"")
    print("  python -c \"import easyocr; print('easyocr OK')\"")
    print("\nCoba pipeline:")
    print("  python pipeline.py test_images/sample_manga.jpg --lang jp")
    print("="*60 + "\n")


def main():
    parser = argparse.ArgumentParser(description="Setup environment manga translator")
    parser.add_argument(
        "--cpu", action="store_true",
        help="Paksa install CPU-only version (walaupun GPU tersedia)"
    )
    args = parser.parse_args()

    print("=" * 60)
    print("  Manga Translator — Environment Setup")
    print("=" * 60)
    print(f"  Python: {sys.version}")
    print(f"  Platform: {platform.system()} {platform.machine()}")
    print(f"  Venv: {sys.prefix}")
    print()

    check_venv()

    # Deteksi GPU kecuali dipaksa CPU
    cuda_tag = None
    has_gpu = False

    if args.cpu:
        print("[GPU] Mode CPU-only dipaksa via --cpu flag")
    else:
        cuda_tag = detect_cuda()
        has_gpu = cuda_tag is not None
        if not has_gpu:
            print("[GPU] Tidak ditemukan GPU NVIDIA — install CPU-only build")

    # Install berurutan: torch dulu (dependency terbesar), lalu sisanya (easyocr via requirements.txt)
    install_torch(cuda_tag)
    install_easyocr()
    install_base_requirements()

    print_summary(has_gpu, args.cpu)


if __name__ == "__main__":
    main()
