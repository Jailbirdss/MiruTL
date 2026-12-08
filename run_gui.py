"""
run_gui.py — Helper launcher untuk menjalankan FastAPI Backend & Next.js Frontend sekaligus.

Usage:
    python run_gui.py
"""

import os
import subprocess
import sys
import time
import webbrowser
from pathlib import Path


def main():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")

    print("=" * 60)
    print(" 🚀 MiruTL Studio Launcher")
    print("=" * 60)


    venv_python = Path(".venv/Scripts/python.exe") if sys.platform == "win32" else Path(".venv/bin/python")
    if not venv_python.exists():
        venv_python = sys.executable

    port = 3005
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        port = int(sys.argv[1])

    # 1. Start FastAPI Backend Server
    print("\n[1/2] Menjalankan FastAPI Backend Server di http://127.0.0.1:8000...")
    backend_proc = subprocess.Popen(
        [str(venv_python), "server.py"],
        env={**os.environ, "MIRUTL_GUI_PORT": str(port)},
    )


    time.sleep(3)

    # 2. Start Next.js Frontend Server
    print(f"[2/2] Menjalankan Next.js Frontend Server di http://localhost:{port}...")
    frontend_cmd = "npm run dev" if port == 3005 else f"npx next dev -H 127.0.0.1 -p {port}"
    frontend_proc = subprocess.Popen(
        frontend_cmd,
        cwd="gui",
        shell=True
    )


    time.sleep(2)
    print("\n✅ MangaTranslator Studio Siap Digunakan!")
    print(f"👉 Buka di Browser: http://localhost:{port}")
    print("Tekan Ctrl+C di terminal ini untuk menutup aplikasi.\n")

    try:
        webbrowser.open(f"http://localhost:{port}")
        backend_proc.wait()

    except KeyboardInterrupt:
        print("\n[Shutdown] Menghentikan server...")
        backend_proc.terminate()
        frontend_proc.terminate()
        print("Server dihentikan.")


if __name__ == "__main__":
    main()
