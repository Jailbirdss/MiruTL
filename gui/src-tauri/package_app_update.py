"""Package a signed application-only update alongside a matching full Tauri installer."""

import argparse
import base64
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path, PurePosixPath
from urllib.parse import quote
from zipfile import ZIP_DEFLATED, ZipFile


TAURI = Path(__file__).resolve().parent


def prepare_application_archive(backend: Path, destination: Path) -> str:
    with ZipFile(backend) as source, ZipFile(destination, "w", ZIP_DEFLATED, compresslevel=6) as output:
        runtime_id = source.read("runtime-id.pending").decode("ascii")
        if not re.fullmatch(r"[0-9a-f]{64}", runtime_id):
            raise ValueError("Invalid runtime marker. Restage the full backend first.")
        names = [item.filename for item in source.infolist()
                 if item.filename.startswith("code/") and not item.is_dir()]
        if "code/server.py" not in names or len(set(names)) != len(names):
            raise ValueError("The backend application archive is missing or contains duplicate files.")
        for name in names:
            if "\\" in name or ".." in PurePosixPath(name).parts:
                raise ValueError(f"Invalid application archive path: {name}")
            output.writestr(name, source.read(name))
    return runtime_id


def signed_package(path: Path, version: str, root_url: str) -> dict:
    signature = Path(f"{path}.sig").read_text(encoding="ascii").strip()
    fields = base64.b64decode(signature, validate=True).decode("utf-8").splitlines()
    if len(fields) < 4 or not fields[2].startswith("trusted comment: "):
        raise ValueError(f"Invalid Tauri signature file for {path.name}.")
    if f"version:{version}" not in fields[2].split("\t"):
        raise ValueError(f"The signature for {path.name} must include app version {version}.")
    return {"url": root_url + quote(path.name), "signature": signature}


def makensis_path() -> str:
    binary = shutil.which("makensis.exe")
    if not binary:
        cache = Path(os.environ["LOCALAPPDATA"]) / "tauri"
        binary = next((str(path) for path in sorted(cache.glob("NSIS-*/makensis.exe"), reverse=True)), None)
    if not binary:
        raise FileNotFoundError("Could not find NSIS in PATH or the existing Tauri NSIS cache.")
    return binary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--exe", type=Path, required=True, help="EXE produced by the full Tauri build")
    parser.add_argument("--full-installer", type=Path, required=True, help="Full NSIS installer and adjacent .sig")
    parser.add_argument("--backend", type=Path, required=True, help="The marked ZIP bundled by that installer")
    parser.add_argument("--notes", default="", help="Optional updater release notes")
    args = parser.parse_args()

    version = json.loads((TAURI / "tauri.conf.json").read_text(encoding="utf-8"))["version"]
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("A stable major.minor.patch version is required for the Windows package.")
    full = args.full_installer.resolve(strict=True)
    exe = args.exe.resolve(strict=True)
    backend = args.backend.resolve(strict=True)
    destination = full.parent
    name = f"MiruTL-Studio_{version}_x64-update.exe"
    outputs = [destination / name, destination / f"{name}.sig", destination / "latest.json"]
    if any(output.exists() for output in outputs):
        raise FileExistsError("Use a release folder without existing application-update assets.")
    root_url = f"https://github.com/Jailbirdss/MiruTL/releases/download/v{version}/"
    full_asset = signed_package(full, version, root_url)

    with tempfile.TemporaryDirectory(prefix="app-update-", dir=destination) as temporary:
        work = Path(temporary)
        archive = work / "application.zip"
        runtime_id = prepare_application_archive(backend, archive)
        update = work / name
        subprocess.run([
            makensis_path(), "/V2", f"/DUPDATE_EXE={update}", f"/DAPP_EXE={exe}",
            f"/DAPP_ARCHIVE={archive}", f"/DAPP_VERSION={version}", f"/DRUNTIME_ID={runtime_id}",
            str(TAURI / "app-update.nsi"),
        ], cwd=TAURI, check=True)
        subprocess.run([
            "node", str(TAURI.parent / "node_modules/@tauri-apps/cli/tauri.js"),
            "signer", "sign", "--app-version", version, str(update),
        ], cwd=TAURI.parent, check=True)
        lightweight = {**signed_package(update, version, root_url), "runtime_id": runtime_id}
        metadata = {
            "version": version,
            "notes": args.notes,
            "platforms": {"windows-x86_64": full_asset},
            "app_only": {"windows-x86_64": lightweight},
        }
        manifest = work / "latest.json"
        manifest.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
        for artifact, output in zip((update, Path(f"{update}.sig"), manifest), outputs, strict=True):
            artifact.rename(output)
    print(f"Prepared {outputs[0].name} ({outputs[0].stat().st_size / 2**20:.1f} MiB) and latest.json.")


if __name__ == "__main__":
    main()
