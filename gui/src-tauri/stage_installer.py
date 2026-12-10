"""Stage the Windows CPU installer from a working checkout and its model cache."""

import importlib.metadata as metadata
import hashlib
import json
import os
import shutil
import site
import subprocess
import sys
import zipfile
from pathlib import Path
from urllib.parse import quote


def copy_tree(source, destination, *excluded):
    shutil.copytree(
        source,
        destination,
        dirs_exist_ok=True,
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc", *excluded),
    )


def stage_vc_runtime(runtime):
    vswhere = Path(os.environ["ProgramFiles(x86)"]) / "Microsoft Visual Studio/Installer/vswhere.exe"
    installation = subprocess.check_output(
        [str(vswhere), "-latest", "-products", "*", "-requires",
         "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath"],
        text=True,
    ).strip()
    redist = Path(installation) / "VC/Redist/MSVC"
    versions = sorted(
        (path for path in redist.iterdir() if path.is_dir() and path.name[0].isdigit()),
        key=lambda path: tuple(map(int, path.name.split("."))),
    )
    libraries = list((versions[-1] / "x64").glob("Microsoft.VC143.*/**/*.dll"))
    if not any(dll.name == "msvcp140.dll" for dll in libraries):
        raise SystemExit("The MSVC x64 redistributable files were not found.")
    for dll in libraries:
        shutil.copy2(dll, runtime / dll.name)


def main():
    tauri_dir = Path(__file__).resolve().parent
    root = tauri_dir.parent.parent
    payload = tauri_dir / "target" / "installer-payload"
    runtime = payload / "python"
    packages = runtime / "Lib" / "site-packages"
    if sys.platform != "win32" or sys.version_info[:2] != (3, 12) or Path(sys.prefix) != root / ".venv":
        raise SystemExit("Use the project Windows Python 3.12 .venv to stage the installer.")

    for name in ("torch", "torchvision"):
        version = next(
            (dist.version for dist in metadata.distributions(path=[str(packages)])
             if (dist.metadata.get("Name") or "").lower() == name),
            "",
        )
        if not version.endswith("+cpu"):
            raise SystemExit(f"Stage the official CPU wheel for {name} in {packages} first.")

    base = Path(sys.base_prefix)
    for name in ("python.exe", "python3.dll", "python312.dll", "vcruntime140.dll", "vcruntime140_1.dll", "LICENSE.txt"):
        shutil.copy2(base / name, runtime / name)
    stage_vc_runtime(runtime)
    copy_tree(base / "DLLs", runtime / "DLLs")
    copy_tree(base / "Lib", runtime / "Lib", "site-packages", "test", "idlelib", "tkinter", "turtledemo")

    copy_tree(
        Path(site.getsitepackages()[-1]), packages,
        "torch", "torch-*", "torchvision", "torchvision-*", "torchvision.libs", "functorch", "torchgen",
        "pip", "pip-*.dist-info", "pytest", "pytest-*.dist-info", "_pytest",
    )
    code = payload / "code"
    code.mkdir(exist_ok=True)
    shutil.copy2(root / "server.py", code / "server.py")
    shutil.copy2(root / "studio_jobs.py", code / "studio_jobs.py")
    copy_tree(root / "pipeline", code / "pipeline", "Tutorial", "Readme")
    copy_tree(root / "glossary", code / "glossary")
    copy_tree(root / "fonts", payload / "fonts")

    stage_model_manifest(tauri_dir, payload)
    print(f"Installer payload ready: {payload}")


def stage_model_manifest(tauri_dir, payload):
    installer = payload / "installer"
    installer.mkdir(exist_ok=True)
    shutil.copy2(tauri_dir / "install-models.py", installer)
    downloads = []
    refs = {}
    home = Path.home()

    def file_entry(source, destination):
        with source.open("rb") as file:
            digest = hashlib.file_digest(file, "sha256").hexdigest()
        return {"path": destination, "size": source.stat().st_size, "sha256": digest}

    def add(name, url, kind, files):
        downloads.append({"name": name, "url": url, "kind": kind, "files": files})

    hub = home / ".cache" / "huggingface" / "hub"
    for model in ("ogkalu/comic-text-and-bubble-detector", "kha-white/manga-ocr-base"):
        repo = f"models--{model.replace('/', '--')}"
        revision = (hub / repo / "refs" / "main").read_text(encoding="utf-8").strip()
        refs[f"huggingface/{repo}/refs/main"] = revision
        snapshot = hub / repo / "snapshots" / revision
        for source in sorted(snapshot.rglob("*")):
            if source.is_file():
                filename = source.relative_to(snapshot).as_posix()
                add(f"{model.split('/')[1]} / {filename}",
                    f"https://huggingface.co/{model}/resolve/{revision}/{quote(filename)}",
                    "file", [file_entry(source, f"huggingface/{repo}/snapshots/{revision}/{filename}")])

    add("LaMa", "https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt", "file", [
        file_entry(home / ".cache/torch/hub/checkpoints/big-lama.pt", "big-lama.pt")
    ])
    for name, version in (("craft_mlt_25k", "pre-v1.1.6"), ("english_g2", "v1.3"), ("korean_g2", "v1.3"), ("zh_sim_g2", "v1.3")):
        filename = f"{name}.pth"
        add(f"EasyOCR / {name}", f"https://github.com/JaidedAI/EasyOCR/releases/download/{version}/{name}.zip", "zip", [
            file_entry(home / ".EasyOCR/model" / filename, f"easyocr/model/{filename}")
        ])
    paddle_base = "https://paddleocr.bj.bcebos.com"
    paddle_models = (
        ("cls/ch_ppocr_mobile_v2.0_cls_infer", "dygraph_v2.0/ch"),
        ("det/ch/ch_PP-OCRv4_det_infer", "PP-OCRv4/chinese"),
        ("det/ml/Multilingual_PP-OCRv3_det_infer", "PP-OCRv3/multilingual"),
        ("rec/ch/ch_PP-OCRv4_rec_infer", "PP-OCRv4/chinese"),
        ("rec/korean/korean_PP-OCRv4_rec_infer", "PP-OCRv4/multilingual"),
    )
    for location, remote in paddle_models:
        name = location.rsplit("/", 1)[-1]
        directory = home / ".paddleocr/whl" / location
        files = [file_entry(directory / filename, f"paddleocr/whl/{location}/{filename}")
                 for filename in ("inference.pdmodel", "inference.pdiparams")]
        add(f"PaddleOCR / {name}", f"{paddle_base}/{remote}/{name}.tar", "tar", files)
    (installer / "models.json").write_text(
        json.dumps({"downloads": downloads, "refs": refs}, indent=2), encoding="utf-8"
    )


def archive_payload():
    target = Path(__file__).resolve().parent / "target"
    payload = target / "installer-payload"
    archive = target / "backend-payload.zip"
    partial = archive.with_suffix(".zip.tmp")
    runtime_digest = hashlib.sha256(b"MiruTL Windows runtime v1\0")
    with zipfile.ZipFile(partial, "w", zipfile.ZIP_DEFLATED, compresslevel=3) as bundle:
        for path in sorted(payload.rglob("*"), key=lambda path: path.relative_to(payload).as_posix()):
            entry = path.relative_to(payload)
            if entry.parts[0] != "models" and path.is_file():
                if entry.parts[0] in {"python", "fonts", "installer"}:
                    runtime_digest.update(entry.as_posix().encode("utf-8") + b"\0")
                    with path.open("rb") as runtime_file:
                        runtime_digest.update(hashlib.file_digest(runtime_file, "sha256").digest())
                bundle.write(path, entry)
        bundle.writestr("runtime-id.pending", runtime_digest.hexdigest())
    partial.replace(archive)
    print(f"Installer archive: {archive} ({archive.stat().st_size / 2**20:.0f} MiB)")


if __name__ == "__main__":
    main()
    archive_payload()
